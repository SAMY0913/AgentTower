# AgentTower · 奶蛙公司

用可旋转的 3D 海岛办公楼查看项目进展。每层对应一个项目，楼顶汇总状态和待确认事项。

## 本地启动

安装 Node.js 24（含 npm），使用支持 WebGL 2 的浏览器。在仓库根目录运行以下命令。

```sh
npm ci
npm test
npm start
```

打开 http://127.0.0.1:4173/ 。端口冲突时可设置环境变量 PORT。服务仅监听本机，按 Ctrl+C 停止。唯一运行依赖是 Three.js 0.188.0（MIT），安装后无需 CDN。

默认是离线演示。静态服务不提供后端，快照请求返回 404 属正常现象。界面显示“未连接”和八层示例办公室（迷你社区、调度工具、AgentTower、游戏开发、AI工具开发、创意制作、日常事务、Muse子代理），不能提交派单。这是一个通用派单工具：接入后任意项目层都可派单，由 Muse 派子代理（Muse子代理一号、二号……）执行。拖动旋转，滚轮或双指缩放。点楼层剖开，再点房间或角色查看详情。点奶蛙拉近，点“返回全景”复位。

## 同源接入

宿主按静态服务的路由提供页面、模块及模型，并在同一来源实现以下接口。使用 HTTPS 和宿主会话认证，服务端校验项目权限、请求来源及 CSRF 防护。不要在前端放入密钥。只返回当前用户可查看的数据。

### GET /api/snapshot

返回完整 JSON 快照。前端每 3 秒轮询，失败时保留最后一次有效数据。示例中的标识仅用于演示，同级 ID 应唯一且稳定。

```json
{"projects":[{"id":"game-dev","name":"游戏开发","rooms":[{"id":"main","title":"游戏开发","agents":[{"id":"muse-sub-6","name":"Muse子代理六号","status":"working","task":"绘制草图","blocker":""}]}]}],"pending":[]}
```

状态可取 idle、working、blocked、review、returned、done、unknown。pending 为待确认条目数组，每项包含字符串 id、text 和 projectId（所属项目）。

### POST /api/dispatch

任意已存在项目都可提交待确认请求。发送 application/json，例如 `{"projectId":"game-dev","text":"检查草图"}`。服务端须自行校验身份、权限和内容，处理重复提交，仅加入待确认队列。成功时返回 2xx 和 `{"pending":{"id":"p1","text":"检查草图","projectId":"game-dev","status":"pending"}}`。回执文本须与提交内容一致。未收到有效回执时先核对队列。执行操作需要另行人工批准。

本仓库只包含前端和本地静态服务。单元测试使用模拟响应，真实宿主联调和手机真机性能尚未验证。
