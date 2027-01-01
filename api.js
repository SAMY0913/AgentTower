const statuses = new Set(['idle', 'working', 'blocked', 'review', 'done', 'returned', 'unknown']);

// 一开始只有奶蛙调度大厅一层；接受派单新建项目后，snapshot 才出现项目层。
export const initial = { projects: [], pending: [] };

function record(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(path + ' 必须是对象');
  }
  return value;
}

function string(value, path) {
  if (typeof value !== 'string') throw new TypeError(path + ' 必须是字符串');
  return value;
}

function required(value, path) {
  if (!string(value, path).trim()) throw new TypeError(path + ' 不能为空');
  return value;
}

function items(list, path, convert) {
  if (!Array.isArray(list)) throw new TypeError(path + ' 必须是数组');
  const seen = new Set();
  return Array.from(list, (entry, index) => {
    const at = path + '[' + index + ']';
    const id = required(record(entry, at).id, at + '.id');
    if (seen.has(id)) throw new TypeError(at + '.id 重复');
    seen.add(id);
    return convert(entry, at, index);
  });
}

function assistantModel(id) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  }
  return 2 + (hash & 3);
}

function pendingItem(entry, path) {
  return { id: required(record(entry, path).id, path + '.id'), text: required(entry.text, path + '.text'), projectId: string(entry.projectId ?? '', path + '.projectId'), projectName: string(entry.projectName ?? '', path + '.projectName') };
}

export function normalize(raw) {
  record(raw, 'snapshot');
  return {
    projects: items(raw.projects, 'projects', (project, path) => ({
      id: project.id,
      name: required(project.name, path + '.name'),
      rooms: items(project.rooms, path + '.rooms', (room, at) => ({
        id: room.id,
        title: required(room.title, at + '.title'),
        agents: items(room.agents, at + '.agents', (agent, key, index) => ({
          id: agent.id,
          name: required(agent.name, key + '.name'),
          status: statuses.has(agent.status) ? agent.status : 'unknown',
          task: string(agent.task ?? '', key + '.task'),
          blocker: string(agent.blocker ?? '', key + '.blocker'),
          model: index === 0 ? 0 : assistantModel(agent.id),
        })),
      })),
    })),
    pending: items(raw.pending, 'pending', pendingItem),
  };
}

async function request(path, options) {
  const response = await fetch(path, {
    mode: 'same-origin', redirect: 'error', cache: 'no-store', ...options,
  });
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  const body = record(await response.json(), path);
  if (body.ok === false || body.success === false || body.error) {
    throw new Error(path + ' 服务端报告失败');
  }
  return body;
}

export function connect(onSnapshot, onError) {
  let active;
  let stopped = false;
  async function poll() {
    if (stopped || active) return;
    active = new AbortController();
    const timeout = setTimeout(() => active.abort(), 10000);
    let snapshot;
    try {
      snapshot = normalize(await request('/api/snapshot', { signal: active.signal }));
    } catch (error) {
      if (!stopped) onError(error);
      return;
    } finally {
      clearTimeout(timeout);
      active = undefined;
    }
    if (!stopped) onSnapshot(snapshot);
  }
  const timer = setInterval(poll, 3000);
  poll();
  return () => {
    stopped = true;
    clearInterval(timer);
    active?.abort();
  };
}

export async function dispatch(text, projectId, projectName) {
  // 已有项目传 projectId（一项目一层，不重复建层）；新项目传 projectName，
  // 审批通过后宿主新建一层。两者至少给一个。
  projectId = string(projectId ?? '', 'projectId').trim();
  projectName = string(projectName ?? '', 'projectName').trim();
  if (!projectId && !projectName) throw new TypeError('projectId/projectName 至少给一个');
  text = required(text, 'text').trim();
  const receipt = await request('/api/dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, ...(projectId ? { projectId } : {}), ...(projectName ? { projectName } : {}) }),
    signal: AbortSignal.timeout(10000),
  });
  const entry = 'pending' in receipt ? receipt.pending : receipt;
  if (entry?.status !== "pending" || [receipt, entry].some(x => x?.status !== undefined && x.status !== 'pending') ||
      entry?.ok === false || entry?.success === false || entry?.error) {
    throw new Error('未进入待确认');
  }
  const item = pendingItem(entry, 'pending');
  if (item.text !== text) throw new Error('待确认回执内容不一致');
  if (projectName && item.projectName && item.projectName !== projectName) throw new Error('待确认回执项目不一致');
  return item;
}
