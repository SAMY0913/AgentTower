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

// 员工按项目命名：项目简称 + N 号，如月球篝火的「篝火1号」、AgentTower 的「AT1号」。
// 新项目招人时由主代理定简称、从 1 号编；normalize 只要求 name 非空，不强制格式，
// 旧名字（如 Muse子代理一号）仍可读，不破坏现有数据。
export function agentName(shortName, index) {
  shortName = required(shortName, 'shortName').trim();
  if (!Number.isInteger(index) || index < 1) throw new TypeError('index 必须是正整数');
  return shortName + index + '号';
}

// 裁撤项目组：POST /api/remove-project，JSON 体 { projectId }（同源、需宿主鉴权/CSRF）。
// 约定：只裁项目层，总控/奶蛙调度层不可裁（宿主应拒绝未知或总控 id）；
// 裁撤只清理楼层与员工登记，做好的成果文件保留在宿主电脑上，项目记录归档可查；
// 成功回执 { removed: { id, status: 'removed' } }（或等价 { id/projectId, status:'removed' }），
// 之后的 snapshot 不再包含该项目层，其未处理 pending 由宿主一并清理或归档。
export async function removeProject(projectId) {
  projectId = required(projectId, 'projectId').trim();
  const receipt = await request('/api/remove-project', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId }),
    signal: AbortSignal.timeout(10000),
  });
  const entry = 'removed' in receipt ? receipt.removed : receipt;
  const id = entry?.id ?? entry?.projectId;
  if (entry?.status !== 'removed' || id !== projectId ||
      entry?.ok === false || entry?.success === false || entry?.error) {
    throw new Error('裁撤未确认');
  }
  return { id: projectId, status: 'removed' };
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
