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

默认是离线演示。静态服务不提供后端，快照请求返回 404 属正常现象。界面显示“未连接”和两层示例办公室，不能提交派单。拖动旋转，滚轮或双指缩放。点楼层剖开，再点房间或角色查看详情。点奶蛙拉近，点“返回全景”复位。

## 同源接入

宿主按静态服务的路由提供页面、模块及模型，并在同一来源实现以下接口。使用 HTTPS 和宿主会话认证，服务端校验项目权限、请求来源及 CSRF 防护。不要在前端放入密钥。只返回当前用户可查看的数据。

### GET /api/snapshot

返回完整 JSON 快照。前端每 3 秒轮询，失败时保留最后一次有效数据。示例中的标识仅用于演示，同级 ID 应唯一且稳定。

```json
{"projects":[{"id":"studio","name":"创意工作室","rooms":[{"id":"design","title":"设计室","agents":[{"id":"a","name":"设计师","status":"working","task":"绘制草图","blocker":""}]}]}],"pending":[]}
```

状态可取 idle、working、blocked、review、returned、done、unknown。pending 为待确认条目数组，每项包含字符串 id 和 text。

### POST /api/dispatch

仅 studio 开放待确认请求。lab 和其他项目只读。发送 application/json，例如 `{"projectId":"studio","text":"检查草图"}`。服务端须自行校验身份、权限和内容，处理重复提交，仅加入待确认队列。成功时返回 2xx 和 `{"pending":{"id":"p1","text":"检查草图","status":"pending"}}`。回执文本须与提交内容一致。未收到有效回执时先核对队列。执行操作需要另行人工批准。

本仓库只包含前端和本地静态服务。单元测试使用模拟响应，真实宿主联调和手机真机性能尚未验证。
