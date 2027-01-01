import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { agentName, connect, dispatch, initial, normalize, removeProject } from './api.js';

const empty = { projects: [], pending: [] };
const agent = id => ({ id, name: id, status: 'working', model: 99 });
const project = (id, agents = []) => ({ id, name: id, rooms: [{ id: 'main', title: id, agents }] });

test('未连接、空楼、空房、无房均不补虚构数据', () => {
  assert.deepEqual(normalize(initial), initial);
  assert.deepEqual(initial, { projects: [], pending: [] }); // 一开始只有奶蛙调度大厅一层
  assert.deepEqual(normalize(empty), empty);
  const raw = { projects: [{ id: 'p1', name: '项目一', rooms: [] }], pending: [] };
  assert.deepEqual(normalize(raw), raw);
});

test('每房主代理按项目绑定，子代理重排、增删后绑定稳定', () => {
  const raw = { projects: [project('mini'), project('tools')], pending: [] };
  const [mini, tools] = raw.projects;
  mini.rooms.push({ id: 'second', title: '2', agents: [agent('another')] });
  tools.rooms[0].agents = [agent('tool')];
  const subs = Array.from({ length: 40 }, (_, i) => agent('sub-' + i));
  mini.rooms[0].agents = [agent('main'), ...subs];
  const before = structuredClone(raw);
  const [a, b] = normalize(raw).projects;
  assert.deepEqual(raw, before);
  assert.deepEqual(a.rooms.map(r => r.agents[0].model), [0, 0]);
  assert.equal(b.rooms[0].agents[0].model, 0);
  const models = new Map(a.rooms[0].agents.slice(1).map(x => [x.id, x.model]));
  assert.deepEqual(new Set(models.values()), new Set([2, 3, 4, 5]));
  mini.rooms[0].agents = [agent('main'), agent('new'), ...subs.slice(1).reverse()];
  for (const sub of normalize(raw).projects[0].rooms[0].agents.slice(2)) {
    assert.equal(sub.model, models.get(sub.id));
  }
});

test('状态白名单、待确认与字段校验', () => {
  const raw = { projects: [project('p1')], pending: [] };
  const states = ['idle', 'working', 'blocked', 'review', 'done', 'returned', 'unknown'];
  const room = raw.projects[0].rooms[0];
  room.agents = [...states, 'bad'].map(status => ({ ...agent(status), status }));
  raw.pending = [{ id: 'p', text: '测试', extra: true }];
  const result = normalize(raw);
  assert.deepEqual(result.projects[0].rooms[0].agents.map(x => x.status), [...states, 'unknown']);
  assert.deepEqual(result.pending, [{ id: 'p', text: '测试', projectId: '', projectName: '' }]);
  for (const value of [null, {}, [], { ...empty, projects: [null] },
    { ...empty, pending: [{ id: ' ', text: 'x' }] }, { ...raw, projects: raw.projects.concat(raw.projects) }]) {
    assert.throws(() => normalize(value), TypeError);
  }
  room.agents[0].task = {};
  assert.throws(() => normalize(raw), /task/);
  room.agents = null;
  assert.throws(() => normalize(raw), /agents/);
});

test('轮询立即启动、3 秒重试、慢请求互斥、停止后忽略迟到响应', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  let resolve;
  const slow = new Promise(r => { resolve = r; });
  const replies = [new Response('', { status: 503 }), Response.json({}), Response.json(empty), slow];
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => replies.shift());
  const snapshots = [], errors = [];
  const stop = connect(x => snapshots.push(x), e => errors.push(e));
  await flush();
  assert.match(errors[0].message, /503/);
  t.mock.timers.tick(2999);
  assert.equal(fetchMock.mock.callCount(), 1);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(errors.length, 2);
  t.mock.timers.tick(3000);
  await flush();
  assert.deepEqual(snapshots, [empty]);
  t.mock.timers.tick(6000);
  assert.equal(fetchMock.mock.callCount(), 4);
  const [path, options] = fetchMock.mock.calls[3].arguments;
  assert.equal(path, '/api/snapshot');
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.redirect, 'error');
  stop();
  stop();
  assert.ok(options.signal.aborted);
  resolve(Response.json(initial));
  await flush();
  t.mock.timers.tick(9000);
  assert.equal(fetchMock.mock.callCount(), 4);
  assert.deepEqual(snapshots, [empty]);
  assert.equal(errors.length, 2);
});

test('派发只发同源 JSON，任意项目可派，拒绝空项目、空文本、假回执和请求失败', async t => {
  const item = { id: 'p1', text: '任务', projectId: '', projectName: '' };
  const confirmed = { ...item, status: 'pending' };
  const replies = [Response.json({ pending: confirmed }, { status: 202 }), Response.json(confirmed),
    Response.json(item), Response.json({ pending: item }),
    new Response(null, { status: 204 }), new Response('', { status: 403 }),
    Response.json({ ok: true }), Response.json({ ok: false, pending: item }),
    Response.json({ pending: { ...item, status: 'done' } }),
    Response.json({ ...item, pending: null }), Response.json({ ...item, status: 'done' }), Response.json({ ...confirmed, text: '其他' })];
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    if (!replies.length) throw new Error('offline');
    return replies.shift();
  });
  for (const args of [[' ', 'studio'], ['x', ''], ['x', '', ' ']]) {
    await assert.rejects(dispatch(...args));
  }
  assert.equal(mock.mock.callCount(), 0);
  assert.deepEqual(await dispatch(' 任务 ', 'studio'), item);
  const [path, options] = mock.mock.calls[0].arguments;
  assert.equal(path, '/api/dispatch');
  assert.equal(options.method, 'POST');
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(options.body), { text: '任务', projectId: 'studio' });
  assert.deepEqual(await dispatch('任务', 'studio'), item);
  while (replies.length) await assert.rejects(dispatch('任务', 'studio'));
  await assert.rejects(dispatch('任务', 'studio'), /offline/);
});

test('新项目派单带 projectName，审批后才建层', async t => {
  const item = { id: 'p2', text: '新任务', projectId: '', projectName: '新项目', status: 'pending' };
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ pending: item }));
  assert.deepEqual(await dispatch('新任务', '', ' 新项目 '), { id: 'p2', text: '新任务', projectId: '', projectName: '新项目' });
  assert.deepEqual(JSON.parse(mock.mock.calls[0].arguments[1].body), { text: '新任务', projectName: '新项目' });
});

test('员工按项目命名，旧名字仍可读', () => {
  assert.equal(agentName('篝火', 1), '篝火1号');
  assert.equal(agentName('AT', 1), 'AT1号');
  assert.equal(agentName(' 篝火 ', 4), '篝火4号');
  for (const args of [['', 1], [' ', 1], ['篝火', 0], ['篝火', 1.5], ['篝火', '1'], [null, 1]]) {
    assert.throws(() => agentName(...args), TypeError);
  }
  const raw = { projects: [project('moon-campfire', [{ id: 'a', name: '篝火1号', status: 'working' },
    { id: 'b', name: 'Muse子代理二号', status: 'done' }])], pending: [] };
  assert.deepEqual(normalize(raw).projects[0].rooms[0].agents.map(x => x.name), ['篝火1号', 'Muse子代理二号']);
});

test('裁撤项目只发同源 JSON，拒绝空 id、假回执和请求失败', async t => {
  const replies = [Response.json({ removed: { id: 'moon-campfire', status: 'removed' } }),
    Response.json({ projectId: 'moon-campfire', status: 'removed' }),
    Response.json({ removed: { id: 'other', status: 'removed' } }),
    Response.json({ removed: { id: 'moon-campfire', status: 'pending' } }),
    Response.json({ ok: true }), new Response('', { status: 403 })];
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    if (!replies.length) throw new Error('offline');
    return replies.shift();
  });
  for (const bad of ['', ' ', null, 1]) await assert.rejects(removeProject(bad), TypeError);
  assert.equal(mock.mock.callCount(), 0);
  assert.deepEqual(await removeProject(' moon-campfire '), { id: 'moon-campfire', status: 'removed' });
  const [path, options] = mock.mock.calls[0].arguments;
  assert.equal(path, '/api/remove-project');
  assert.equal(options.method, 'POST');
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(options.body), { projectId: 'moon-campfire' });
  assert.deepEqual(await removeProject('moon-campfire'), { id: 'moon-campfire', status: 'removed' });
  while (replies.length) await assert.rejects(removeProject('moon-campfire'));
  await assert.rejects(removeProject('moon-campfire'), /offline/);
});
