# AgentTower · 奶蛙公司

用可旋转的 3D 海岛办公楼查看项目进展。一开始只有奶蛙调度大厅一层；接受派单新建项目后才起一层新楼（带模拟经营式建层动画：脚手架、吊车、楼层升起、工位弹入、招牌上移，约 4 秒），一项目一层，已有项目派单不重复建层。员工由主代理奶使招揽并分配到项目层：working 时坐在工位椅子上对电脑敲键盘，review 站起举牌等验收，blocked 举感叹号，idle 去休息区。

## 本地启动

安装 Node.js 24（含 npm），使用支持 WebGL 2 的浏览器。在仓库根目录运行以下命令。

```sh
npm ci
npm test
npm start
```

打开 http://127.0.0.1:4173/ 。端口冲突时可设置环境变量 PORT。服务仅监听本机，按 Ctrl+C 停止。唯一运行依赖是 Three.js 0.188.0（MIT），安装后无需 CDN。

默认是离线演示。静态服务不提供后端，快照请求返回 404 属正常现象。界面显示“未连接”和只有奶蛙调度大厅一层，不能提交派单。这是一个通用派单工具：接入后可选已有项目派单，或填新项目名派单新建一层，由 Muse 派子代理（Muse子代理一号、二号……）执行。拖动旋转，滚轮或双指缩放。点楼层剖开，再点房间或角色查看详情。点奶蛙拉近，点“返回全景”复位。

## 同源接入

宿主按静态服务的路由提供页面、模块及模型，并在同一来源实现以下接口。使用 HTTPS 和宿主会话认证，服务端校验项目权限、请求来源及 CSRF 防护。不要在前端放入密钥。只返回当前用户可查看的数据。

### GET /api/snapshot

返回完整 JSON 快照。前端每 3 秒轮询，失败时保留最后一次有效数据。示例中的标识仅用于演示，同级 ID 应唯一且稳定。

```json
{"projects":[{"id":"game-dev","name":"游戏开发","rooms":[{"id":"main","title":"游戏开发","agents":[{"id":"muse-sub-6","name":"Muse子代理六号","status":"working","task":"绘制草图","blocker":""}]}]}],"pending":[{"id":"p1","text":"检查草图","projectId":"","projectName":"新项目"}]}
```

状态可取 idle、working、blocked、review、returned、done、unknown。pending 为待确认条目数组，每项包含字符串 id、text、projectId（已有项目）和 projectName（新建项目名，二选一）。projects 为空数组时大楼只有奶蛙层。

### POST /api/dispatch

已有项目传 projectId，新项目传 projectName（审批通过后宿主新建一层并招揽子代理分配）。发送 application/json，例如 `{"projectId":"game-dev","text":"检查草图"}` 或 `{"projectName":"新项目","text":"检查草图"}`。服务端须自行校验身份、权限和内容，处理重复提交，仅加入待确认队列。成功时返回 2xx 和 `{"pending":{"id":"p1","text":"检查草图","projectId":"game-dev","projectName":"","status":"pending"}}`。回执文本须与提交内容一致。未收到有效回执时先核对队列。执行操作需要另行人工批准。

本仓库只包含前端和本地静态服务。单元测试使用模拟响应，真实宿主联调和手机真机性能尚未验证。
