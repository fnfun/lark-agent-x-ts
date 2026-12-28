# 版本规划

[English](roadmap.md) | 简体中文

2026-11-10 制定。对照对象是官方 [larksuite/cli](https://github.com/larksuite/cli) v1.0.99（commit `1bfdcc2`，2026-11-04）的 shortcut 命令和 `internal/registry/catalog/services/*.json` 接口目录；本项目现状以 v0.1.0 的 `src/` 为准。

## 口径

- **只算 user 身份能用的**。纯 bot 的不做：IM 加急（`urgent_*`）、合并转发（`merge_forward`）、卡片更新（`messages patch`）、`event +subscribe`；会议的 `+meeting-join` / `+meeting-leave` / `+meeting-end` / `+meeting-invite`；任务智能体（`agent register_agent` 等 3 个）；`application` 的斜杠命令。官方 `+messages-edit` 只能用 bot 身份，本项目以个人身份已经能编辑。
- **需要音视频的不做**：会中操作（截图、倒计时、会中聊天与表情、会中事件），妙记音视频的上传与下载（`minutes +upload` / `+download`）。会议记录、纪要、逐字稿、妙记文字内容都要做。
- **不追求逐条对齐**。官方 user 身份可用的操作约 600 个，按 agent 常用程度挑；没封装的用透传命令兜底（`larkx-cli api` 调网关，v0.3 新增的 `larkx-cli web` 调网页接口）。
- 全部走网页登录态（扫码得到的 cookie），不建应用、不用 OpenAPI。

### 通道

本项目没有 OpenAPI，每个领域的协议来源不同，决定了难度：

| 通道 | 说明 | 风险 |
|---|---|---|
| 网关（已有） | `assets/cmd_map.json` 里已有请求类型，protobuf，和 IM 同一条路 | 低：只需实测字段 |
| 网关（待提取） | 同为网关 protobuf，但定义在日历、邮箱等网页应用自己的前端包里，现有协议管线只提取了 messenger 的包 | 中：先扩展 `scripts/proto-pipeline/` |
| 网页接口 | 各业务网页应用的 HTTP + JSON 接口（云文档、审批、OKR、妙记等），带登录 cookie 与 csrf | 中：从前端代码提取路径，再用只读请求实测 |
| 协同通道 | 文档、表格、多维表格、幻灯片在浏览器里的编辑走实时协同（changeset），不是普通 HTTP 写接口 | 高：可能只能做到只读 + 导入式新建 / 整体覆盖 |

## 对照总表

"官方规模"是 user 身份可用的 shortcut 数 + 目录接口数（两者有重叠）。本项目在 IM 以外除透传外都未实现。

| 领域 | 官方规模 | 本项目 | 通道 | 版本 |
|---|---|---|---|---|
| IM | 25 + 46 | 主链路齐，缺一批过滤维度与群设置，见下文 | 网关（已有） | v0.2 |
| 通讯录 | 3 + 1 | 只有名字解析 | 网关（已有）：`users.PullUserProfileRequest` 等 | v0.2 |
| 任务 | 17 + 36 | 无 | 网关（已有）：`todo.*` / `todo.v1.*` 约 150 个，含建、改、删、完成、评论、清单、分组、自定义字段、成员 | v0.3 |
| 云文档 / 云盘 / 知识库 / Markdown 文件 | 15 + 40 + 13 + 5，接口 35 | 无 | 网关（已有）只有文档列表、按 URL 取元信息、建文档、综合搜索（`usearch.UniversalSearchRequest`）；正文、云盘、知识库走网页接口；正文编辑走协同通道 | 读与非协同写 v0.4，编辑 v0.6 |
| 日历 | 14 + 18 | 无 | 网关（已有）只有日历、忙闲、会议室、RSVP 回复；日程增删改与参会人在日历应用的包里，需要先提取 | v0.5 |
| 电子表格 | 66 + 8 | 无 | 网页接口 + 协同通道 | v0.6 |
| 多维表格 | 117 | 无 | 网页接口 + 协同通道 | v0.6 |
| 邮箱 | 29 + 57 | 无 | 网关（已有）只有元数据和 feed 类；收发、草稿、文件夹在邮箱应用里，可能是网关（待提取）也可能是网页接口 | v0.7 |
| 审批 | 14 | 无 | 网页接口（网关里只有待办计数） | v0.7 |
| 会议记录 / 妙记 / 纪要 | 9 + 8 + 2（去掉 bot 与音视频后） | 无 | 网页接口 | v0.8 |
| OKR | 20 + 23 | 无 | 网页接口（独立站点） | v0.8 |
| 考勤 | 1 | 无 | 网页接口 | v0.8 |
| 幻灯片 / 画板 / 思维笔记 | 13 + 4 + 2，接口 13 | 无 | 网页接口 + 协同通道 | v0.9 |
| 妙搭 | 98 | 无 | 网页接口（独立站点，认证方式待确认） | v0.9 |

## 版本

每个版本独立可发布：做完一个版本就跑完验证、更新 README 与 `docs/compat.md` 的"新增"行，再开下一个。网页接口类的版本，第一步都是提取接口并实测只读调用，结论写进对应模块的文件头注释（接口来源、实测日期）。

### v0.2：IM 与通讯录补齐

全部是网关（已有）的请求，不需要新底座。

第一批（agent 收益最大）：

- 按用户发私聊：`send` / `send-image` / `send-file` / `history` 接受 `--user <user_id>`，经 `createChat` 换成私聊 chat_id。
- 搜消息补过滤：`search-messages` 加 `--at-me`、`--at <user_id>`、`--attachment <类型>`、`--chat-type`、`--sender-type`。
- 用户资料：`larkx-cli user <user_id>` 输出部门、邮箱、状态、签名；`larkx-cli search-users` 支持"聊过的人""外部用户""已离职"过滤；`larkx-cli search-bots` 搜机器人。
- 会话列表：`larkx-cli chat-list` 从服务端列群与私聊（按活跃排序、`--exclude-muted`）。`chats` 是 fork 版命令，保持只读本地库不变。
- 群搜索与群信息：`larkx-cli chat-search`（按群名、`--member`、`--managed`、`--mode`）；`larkx-cli group info <chat_id>`（群主、人数、描述、模式）。

第二批（群设置与发送细节）：

- 免打扰：`larkx-cli mute <chat_id...>`（`--remove`、`--at-all`）。
- 群昵称：`larkx-cli group nickname`。
- 群管理员：`larkx-cli group admin add/remove`。
- 发言权限：`larkx-cli group moderation`。
- 入群申请：`larkx-cli group requests`（`--approve` / `--reject`）。
- 群分享链接：`larkx-cli group link`。
- 标签管理：`tags` 加 create、rename、delete、add、remove。
- 发视频（带封面）和语音；`--md` 里的图片自动上传；富文本附件区。
- 整个话题转发（`forward --thread`，协议形态需抓包）；文件夹类消息列出子文件与下载。
- 体验项：`history` 的 `--order` 与 `--reactions`；`shortcut` 的插入位置。

验收：只读命令对真实账号实测；写操作只在 `larkx-cli self-chat` 和自建的测试群里做。

**进展（2026-11-10，已完成）。** 实际做法与上面有两处不同：私聊不用 `--user`，而是在 `<chat_id>` 的位置写 `user:<user_id>`（参数解析器做不到"有某个选项时省掉位置参数"）；`chat-search` 没有 `--managed`（服务端的群搜索过滤里没有这个字段）。

- 在真实账号上实测过（读操作；写操作只做在自聊会话、只有自己的测试群和测试标签上，随后还原）：第一批的全部命令；`send-video` / `send-audio`（下载回来逐字节一致，时长正确；服务端只保留语音的整秒，所以发送时四舍五入）；`send --md` 的内嵌图片与 `--attach`；`forward --thread`；`history --order/--reactions`；`mute`（含 `--at-all`）、`group nickname`（`members` 能显示，取自成员列表的 `metas`）、`group moderation`、`group link`、`tags` 的增删改。
- 按协议定义实现、用假服务端测试覆盖（请求按真实定义严格编码），但实测会涉及他人，所以**没有实测**：`group admin`（要有别的成员）、`group requests --approve/--reject`（要有人申请）。
- 顺延：文件夹消息的子文件列表需要 `media.v1.*` 的定义，现有协议管线没提取到（`cmd_map.json` 里有名字、没有定义），随 v0.3 的管线扩展一起做。2026-11-13 已做（`larkx-cli folder`，库的 `LarkClient.listFolder`）：`media.v1` 的浏览请求原来是桌面端 SDK 本地处理的（网页网关回 “command not found”），网页版改调文件域名的 `GET /api/folder/browse`（protobuf `pan.BrowseFolderResponse`，每页最多 50 条）；同一域名还能解压压缩包文件消息（`/api/package/uncompress`），`folder` 也一并列出。在两个账号上用发到自己会话的 zip 实测（60 个文件的翻页、子文件夹、用 `download --key` 下载里面的文件）；真正的文件夹消息造不出来，只有桌面端的分片上传器会发，因此这部分依据的是网页版把它的内容当 `FileContent` 解析、key 即文件夹 key。放弃：`shortcut` 的插入位置，服务端怎么处理 `position` 只能靠在真实账号上写入才能确认。

### v0.3：多领域底座 + 任务

底座（后续每个版本都依赖它）：

- **网页登录态验证**：逐个确认扫码得到的 cookie 能否直接调用云文档、云盘、知识库、日历、邮箱、审批、OKR、妙记、考勤、妙搭的网页接口，各自需要什么 csrf 或二次换票。结论写成一张可用性表，放在 `src/web.ts` 的文件头注释里。用不了的领域在这里就调整后续版本。
- **`src/web.ts`**：网页接口客户端。处理租户域名、cookie、csrf、重定向换票；错误映射到 `AuthExpired`、`NetworkError`、`HttpError`；不用 `Bun.*`，保证能在 Node 下运行。
- **`larkx-cli web <METHOD> <路径> [json]`**：网页接口透传，归 `system` 分组。
- **协议管线扩展**：`scripts/proto-pipeline/` 支持提取日历、邮箱等应用的前端包，产物仍进 `lark_all.binpb`，核心子集按需加入。
- **代码组织**：新领域放 `src/domains/<领域>.ts`（库）和 `src/cli/<领域>.ts`（命令），`LarkClient` 只保留 IM。库入口按领域导出。
- **命令形态**：`larkx-cli <领域> <动作>`，领域名用 `task`、`doc`、`drive`、`wiki`、`md`、`sheet`、`base`、`cal`、`mail`、`approval`、`vc`、`minutes`、`okr`、`attendance`、`slides`、`board`、`apps`，都不与 fork 版的命令重名。所有命令支持 `--json`。
- **权限**：每个新命令（或"命令.动作"）都登记进 `src/permissions.ts`。现有分组的说明从 IM 措辞扩展到通用。另外新增 `destroy` 分组，收删除类操作（删文档、删记录、删日程、邮件进回收站），让"能写不能删"的规则一条就能配。

任务（第一个用网关做的新领域，用来验证底座）：

- 我的任务、与我相关、搜索。
- 建、改、完成、重开、删。
- 子任务与父任务、负责人与关注人、提醒、评论、附件。
- 清单：建、搜、成员、往清单加任务、分组。

验收：`bun test`（假服务端）；真实账号只读查询；写操作只在自建的测试清单里做。

**进展（2026-11-10，已完成）。**

- 底座：协议管线能提取以数组注册的命名空间，所有 `*.v1` 定义都有了（`cmd_map.json` 与核心资产不变）；网页登录态可用性表（`src/web.ts` 文件头）；`WebSession` 与 `larkx-cli web`；命令行入口的命令组；权限分组 `destroy`；命令文件共用的工具抽到 `src/cli/common.ts`。
- 任务：`larkx-cli task list/search/get/subtasks/create/update/complete/delete/comment/comments/lists/list-create/list-delete` 与库的 `Tasks`，全部在真实账号上用专为测试新建、测完删除的任务和清单实测过。协议的实际行为（哪些请求能用、修改的 commit 编码、截止时间以秒计）写在 `src/domains/task.ts` 文件头。
- 2026-11-13 补上，在两个账号上用专为测试新建、事后删除的清单和任务实测：清单里的任务（`task list --list`、`Tasks.listTasks`；`GetContainerMetaDataAndGroupInfoRequest` 按分组给出全部任务，服务端要求异步加载的超大清单报错，因为 `LoadContainerTasksRequest` 回的是空的）、截止前若干分钟的一个提醒（`--remind`；建任务时给两个会报错 121005；单位是分钟的依据是账号默认提前量 30 和 OpenAPI 的 `relative_fire_minute`，测试租户上没收到提醒通知可供核对）、附件（`task attach/detach`，Drive 挂载点 `task`；附件 commit 按 guid 增删条目）。另有搜任务清单、把已有任务放进或移出清单、分组（`task list-search`、`list-add/list-remove`、`sections`、`section-add/rename/rm`）。未做：清单成员（涉及他人）。`task list` / `get` 不再显示已删除的任务（服务端仍会返回清空了的条目）。细节见 `src/domains/task.ts` 开头。
- 留给后续版本的发现：审批、考勤在测试租户上 404，妙搭在 Lark 国际版没有入口；测试账号里没有文档、日程数据，后续版本要先建测试资源再读写。

### v0.4：云文档、云盘、知识库（读 + 非协同写）

- 搜索：文档、知识库、表格，走综合搜索。
- 读正文：`larkx-cli doc fetch <url|token>` 输出 Markdown。docx 块结构转 Markdown 需要自己写，先确认网页接口的块格式能否套用现成转换库。
- 文档里的图片与附件下载、历史版本列表。
- 云盘：列目录、元信息、上传、下载、建文件夹、复制、移动、删除、改标题、导入（Markdown、Word、Excel 转在线文档）、导出。
- 评论：列出、发表、回复、解决。
- 权限：查看与增删协作者、公开设置、申请权限。
- 知识库：空间列表、节点树、按 URL 解析节点、建节点、移动、复制、删除、空间成员。
- Markdown 文件：建、取、覆盖、比对。
- 数字人：收到文档链接时，自动取正文放进提示词（大小有上限）。2026-11-13 已做，见兼容文档（`docs/compat.zh-CN.md` 的数字人提示词一行）；在两个账号上用发到自己会话的链接核对过。

新建文档先用"导入 Markdown"实现，不依赖协同通道。

**进展（2026-11-10，部分完成）。** 云文档网页接口的路径和请求格式取自云文档网页应用的 JS（预载和按需加载的代码块；路径是租户域名下的 `/space/api/...`）。已完成并在两个测试账号（Lark 与飞书）上用专为测试新建、测完移进回收站的文档和文件夹实测：`larkx-cli doc search/ls/create/import/rm/fetch` 与库的 `Docs`；`fetch` 把 docx 转成 Markdown（导入 Markdown 再读回来核对过）；`WebSession` 会带云文档的 csrf，并支持表单与 multipart 请求体。接口的实际行为写在 `src/domains/docs.ts` 文件头，块格式写在 `src/domains/docx-markdown.ts` 文件头。

- 2026-11-11 补上，同样在两个账号上实测：`rename`、`mv`、`cp`、`trash` / `restore`、`upload`（超过 4MB 分块）/ `download`、`export`（docx 导出 docx / pdf，表格导出 xlsx）、评论（`comments` / `comment` / `reply` / `resolve` / `comment-rm`，库的 `DocComments`）和分享（`sharing` / `set-link`，库的 `DocPermissions`）。把测试文档的链接范围放宽被会话的安全检查拦下，`set-link` 只用"设成当前值"验证过。评论和权限的细节写在 `src/domains/doc-comments.ts`、`src/domains/doc-permissions.ts` 文件头。
- 知识库，2026-11-11 补上：`larkx-cli wiki spaces/ls/get/create/rename/mv/cp/rm` 与库的 `Wiki`；`doc` 各命令接受知识库链接（先解析成对应文档）。在飞书账号的个人文档库里用专为测试新建、测完删除的页面实测；Lark 账号没有知识空间；通过 HTTP 新建空间在两个账号上都回 920004103（网页自己的请求在浏览器网络事件和页面钩子里都抓不到），所以不提供新建空间。细节写在 `src/domains/wiki.ts` 文件头。
- 未做：增删协作者和空间成员（涉及他人）、新建知识空间（见上）。Markdown 文件与本地草稿的比对已于 2026-11-13 补上（`doc diff <文件> <本地文件>`，项目里自写的 Myers 行 diff，输出与 `diff -u` 对照过；两个账号）。Markdown 文件本身是云空间文件：`doc upload` 新建、`doc cat` 读取、`doc upload --replace` 作为新版本覆盖。

### v0.5：日历

- 日程：今日或指定范围的议程、详情、搜索。
- 建、改（增减参会人）、删（重复日程按范围）、转让组织者、回复邀请、通过分享链接加入。
- 忙闲查询与多人共同空闲、推荐时间段、找会议室。
- 日程关联的会议与纪要。

先决：v0.3 的协议管线扩展要能提取日历应用里的日程增删改请求。

**进展（2026-11-10，大部分完成）。** `larkx-cli cal calendars/agenda/get/create/update/delete` 与库的 `Calendar`，在飞书测试账号上用专为测试新建、测完删除的日程实测。日程走日历网页应用的 `calendarweb` 命令（1002001 列出、1002003 新建、1002004 修改、1002005 删除、1002006 按 id 取），cmd 映射里没有这些号，由 `LarkClient.command` 按号调用；同一应用里的 `calendar.v1.*` 命令号回"command not found"。细节写在 `src/domains/calendar.ts` 文件头。

- 2026-11-13 补上，在两个账号上用专为测试新建、事后删除的日程实测：日程搜索（`cal search`、`Calendar.search`；网页版的 SEARCH_CALENDAR_EVENT，1010036，可带时间范围）和一些人在某段时间是否忙（`cal busy`、`Calendar.busy`；对他们的主日历调 `calendarevents.GetBusyUserRequest`，主日历由 WEB_GET_USER_ATTENDEES_BY_USER_IDS，1002008，查到；回空表示空闲，老版忙闲请求回的空包多半也是这个意思）。只在自己的日历上核对过：问别人的忙闲虽是读操作，但要有别人的日程才能对照。
- 重复日程，2026-11-13 在两个账号上用专为测试新建、事后删除的日程实测：`cal create --rrule`；`agenda` 列出每一次（网页列表对一组重复日程只返回一条、时间是第一次，所以改从网关的 `QueryInstanceRequest` 取每一次，它在服务端按规则展开并套用例外；之前 `agenda` 把重复日程显示在第一次的日期，并把删掉的那一次当成日程列出）；`cal delete --at --scope this|future|all`。
- 未做：参会人（邀请他人）、回复邀请、推荐时间、会议室。日程关联的会议纪要按“两个平台都有”的规则跳过：`calendarevents.GetInstancesInfoRequest` 在飞书账号上回 `inNotesFg` 为 true，在 Lark 账号上为 false，在那里挂纪要文档（`CreateNotesDocRequest` 再 `SaveInstanceNotesRequest`）回 “creatorUserID not in fg”（2026-11-13 核对）。参会人与回复邀请会涉及他人；服务端只回答整段时间忙不忙，给不出推荐时间需要的忙碌区间。会议室：网关有现成的请求（`calendarevents.PullBuildingsRequest`、`PullMeetingRoomsInBuildingRequest` 等），但两个测试租户都没有配置会议室（2026-11-13 查询为空），没有数据可以核对。

### v0.6：协同编辑：文档、表格、多维表格

开工前先做一次协同通道评估：编辑走什么帧、能否只发增量、冲突怎么处理。按结论二选一：

- **可行**：文档的局部更新、追加与插图，表格单元格读写，多维表格记录增删改，都走协同通道。
- **成本过高**：降级为只读 + 导入式新建 / 整体覆盖，或者改用官方 OpenAPI（需要建应用，会改变本项目的定位）。到这一步时再请你决定。

范围（按 agent 常用程度挑，其余用透传兜底）：

- 文档：局部更新、追加、插入图片附件、历史回滚。
- 表格：工作表列表与信息、读写区域、CSV 导入导出、查找替换、增删行列、新建表格。
- 多维表格：表、字段、记录的增删改查，视图列表与筛选，记录搜索、附件、数据查询。仪表盘、表单、自动化、角色、应用模式这几块面大、使用少，不在本版。

**进展（2026-11-11，多维表格、电子表格和文档完成）。** 协同通道走普通 HTTP 就能用：`POST /space/api/rce/messages` 承载的就是网页通过 WebSocket 发的 `USER_CHANGES` 消息，member id 由客户端自定，不需要 ticket，服务端回 `ACCEPT_COMMIT`。消息格式是在无头 Chrome（DevTools 协议）里打开专为测试新建的资源、记录网页自己的流量得到的，再用 HTTP 重放验证。

- 多维表格，两个账号都实测完成：`larkx-cli base tables/fields/records/add/set/rm/field-add` 与库的 `Base`（文本、数字、单选和多选（没有的选项自动新建）、日期、复选框、超链接）。细节写在 `src/domains/base.ts` 文件头。
- 多维表格还能列出视图、按视图顺序读记录、按字段值筛选（在读到的记录里本地筛选）。
- 多维表格也能新建、删除数据表和删除字段（2026-11-11 起，两个账号实测）：`larkx-cli base table-add/table-rm/field-rm`；数据表走 `BITABLE_BASE` 消息，见 `src/domains/base.ts` 文件头。
- 多维表格也能搜索记录（`--search`，任一字段含有该文字）；和 `--where` 一样读完整张表后在本地筛选，再按 limit 截断。
- 多维表格附件，两个账号都实测完成（2026-11-11）：`larkx-cli base attach` 与 `Base.attach` 把文件（挂载点 `bitable_file`，挂在多维表格上）上传到附件字段；单元格格式是按服务端报出的缺失键 `id` 补全后，从它存下的值确认的，网页能正常显示。
- 多维表格视图 2026-11-11 起可以新建（表格视图）和删除，两个账号实测：`larkx-cli base view-add/view-rm`。
- 多维表格也能新建看板、表单、画册、日历和甘特视图（`view-add --type`，2026-11-11 起两个账号实测，每种都在网页里核对过）。
- 多维表格视图也能设置排序、分组和筛选（`larkx-cli base view-sort/view-group/view-filter`，2026-11-11 起两个账号实测，在网页里核对过）：`view.sortRecordsV2`、`view.setGroup`、`view.setFilter`。服务端会存下这些设置，但列出视图记录时不按它筛选和排序（由网页自己处理），所以 `records --view` 仍是服务端给的顺序。
- 多维表格也能新建附件字段（`field-add --type attachment`，2026-11-13 起，两个账号）：和其他字段一样建，类型号 17、界面类型 `Attachment`，服务端补上的 property（`{capture: []}`）与新建多维表格自带的附件字段相同；往里上传的文件能读回。
- 多维表格人员字段，2026-11-13 起两个账号：`field-add --type person`，`add` / `set` 填 user_id（名字经网关查好）。单元格是 `{users: [{userId, name, enName}]}`，是从服务端自己在“创建人”字段里存的值读出来的（之前试的数组形式都被以 `type_mismatch` 拒绝）；读出时显示名字，创建人、修改人字段也一样。
- 多维表格关联字段也已支持（同日，两个账号）：`field-add --type link`（`--link-table`，默认本表；property 是 `{tableId, multiple: true}`），单元格是被关联记录的 id，读出时显示服务端维护的 `displayValue` 里的文字。查找引用和公式由服务端计算，单元格没有可写的。
- 多维表格公式与查找引用字段（2026-11-13，两个账号，在专为测试新建、事后删除的多维表格上实测）：`field-add --type formula --formula '[单价]*[数量]'`（本表字段写成 `[字段名]`，换成服务端的 `bitable::$table[..].$field[..]` 引用）与 `--type lookup --from <数据表> --take <字段> --match '对方字段=本表字段;...' --rollup sum` 等（在另一张表或本表里按条件查，条件可用 `!=`）。值由服务端计算，放在快照和每页记录的 `formulaInfo` 里，`records` 读出计算结果（之前读出为空）。格式取自多维表格网页应用的代码，细节写在 `src/domains/base.ts` 文件头。
- 多维表格未做：服务端筛选与搜索。接口找到了（`ondemand/records` 带 `localViewConfig`、`search-records`），但只对服务端按需加载（`rank_page`）的大表开放，其余表回 “table is not ondemand table”；测试租户单表上限 2000 行（Lark）和 2 万行（飞书），导入到上限的表仍是全量加载，造不出能实测的表。网页对这类表也是本地筛选，`records --where/--search` 与之一致。
- 电子表格，两个账号都实测完成（飞书账号重新登录后补测）：`larkx-cli sheet tabs/read/write/append/insert-rows/delete-rows/insert-cols/delete-cols` 与库的 `Sheets`。写入走 `v2/sheet/user_changes`（单元格动作的 protobuf）；读取导出 .xlsx 再解析，因为页面里的单元格块是未公开的编码。细节写在 `src/domains/sheet.ts` 文件头。
- 电子表格也能写公式（2026-11-11 起，两个账号实测；插入删除行列后服务端会平移公式里的引用）：网页发公式时带上解析结构（引用、逆波兰树、文本片段），`src/domains/sheet-formula.ts` 按同样规则生成；服务端不存计算结果，网页打开时自己算，已在飞书账号的浏览器里核对。所以读取时这类公式显示为 `=公式`。引用其他工作表时带上该表的 id（2026-11-11 起，两个账号实测，并在浏览器里核对过计算结果）。
- 电子表格也能查找替换（`larkx-cli sheet replace`，2026-11-11 起两个账号实测）：从导出的 .xlsx 读单元格，只写回改到的格子，跳过公式单元格（导出里即使显示计算结果也能认出是公式）。
- 电子表格也能新增、删除工作表（`larkx-cli sheet tab-add/tab-rm`，2026-11-11 起两个账号实测）；删掉后约半分钟内页面里的工作表列表仍会列出它。
- 电子表格也能设置格式（`larkx-cli sheet style`：加粗、斜体、下划线、删除线、字体颜色和填充色、对齐、字号；2026-11-11 起两个账号实测，在浏览器和导出的 .xlsx 里都核对过）。
- 电子表格也能设置数字格式（`style --format`）和合并单元格（`larkx-cli sheet merge`，`--undo` 取消），2026-11-11 起两个账号实测。
- 电子表格也能读写 CSV（`sheet read --csv`、`sheet append --csv <文件|->`，2026-11-13 起，两个账号，含引号里的逗号、引号与换行的往返实测）；CSV 文件用 `doc import` 成为新表格。
- 电子表格也能设置边框（`style --border all|outer|none`、`--border-color`；2026-11-13 起两个账号实测，在网页和导出的 .xlsx 里都核对过）：样式动作可以逐条边单独设置 `borderTop` / `borderRight` / `borderBottom` / `borderLeft`，不会动单元格的其他格式。（网页自己设边框用的动作 74 会重写整套样式元组。）
- 文档，两个账号都实测完成：`larkx-cli doc append/write` 与库的 `DocEditor`，可以往 docx 末尾追加 Markdown 或替换正文。提交走 `POST /space/api/docx/blocks/user_change`，按块的 json0 风格操作（新块 `oi`，父块 `children` 上 `li`/`ld`）；操作格式取自 docx 编辑器代码而非网页观察，用"Markdown 写进去再读回来"在服务端核对。细节写在 `src/domains/doc-edit.ts` 文件头。2026-12-28 起 `doc write` 用一次提交插入新正文并删除旧正文（带图片时，旧正文在写回图片 token 的那次提交里删除）；这一改动目前只在假服务端上跑过，还没在测试账号上实测。
- 文档还能原地查找替换（`larkx-cli doc replace`）：块的文本操作整段替换带属性的文字，每个字保留原有属性；多行文字按服务端校验的 Etherpad 换行规则编码。
- 文档历史记录，两个账号都实测完成（2026-11-11）：`larkx-cli doc history/history-fetch/revert` 与库的 `DocHistory`，列出 docx 的历史记录、读某条记录时的内容、还原到某条记录。接口是在飞书账号的无头浏览器里观察网页的历史记录面板得到的，再用 HTTP 重放验证；细节写在 `src/domains/doc-history.ts` 文件头。
- 文档附件，两个账号都实测完成（2026-11-11）：`larkx-cli doc attach` 与 `DocEditor.attach`。块结构（`view_type: "Preview"` 的 `view` 块里放一个 `file` 块）是在飞书账号的无头浏览器里观察网页插入文件得到的；网页里能正常预览附件。
- 划词评论，两个账号都实测完成（2026-11-11）：`larkx-cli doc comment --quote` 与 `DocComments.add(ref, text, {quote})` 先建锚在块上的评论，再给这段文字加 `comment-id-<id>` 属性（在飞书账号上观察网页流量得到；网页能显示高亮和评论）。删除评论时不用改文字，网页会自动不再高亮。细节写在 `src/domains/doc-comments.ts` 文件头。
- 文档的表格和图片 2026-11-11 起可以写入（图片先建块，再挂在块上上传文件，最后写回 token）。
- 注意：用飞书测试账号的 cookie 在无头浏览器里观察网页，导致该会话被服务端注销，需要重新登录。

### v0.7：邮箱 + 审批

- 邮箱：列信、读信与会话、搜索、发信、回复、转发、草稿、文件夹与标签、移动与标记、回收站、收信规则、签名与模板、分享到会话、`mail watch` 监听新邮件（能否复用长连接推送待确认）。
- 审批：我的待办与已办、实例详情、可发起的审批定义、发起、同意、拒绝、转交、加签、退回、抄送、催办、撤回。

**进展（2026-11-10，卡住）。** 邮箱：两个测试账号都没有邮箱（`mails.ListConnectedEmailAccountsRequest`、`mails.GetTenantDomainsRequest` 都返回空），没有可读可发的邮件。审批：Lark 测试租户上不可用；飞书上能打开管理后台（`www.feishu.cn/approval/admin/`，接口在 `/approval/admin/api/` 下）和数据分析应用（`/approval/web/`，`/approval/web/api/...`：实例管理查询、代理审批、效率报表），但普通用户用的审批中心（待办、同意 / 拒绝、发起审批）在客户端内嵌的小程序里，入口和接口还没找到。2026-11-13 补查：审批中心是飞书小程序 `cli_9cb844403dbb9108`（页面如 `pc/pages/requested/index`），管理后台通过 `client/mini_program/open` 跳过去；租户域名下的 `/approval/` 各路径回 502，`www.feishu.cn` 上只有 `/approval/admin/` 和 `/approval/web/` 能打开，它们的代码里只有管理员用的实例管理接口（`instance/queryList`、`adminOperate`、`adminTransfer` 等，操作的是别人的审批）。网关里没有小程序取代码包或登录的请求，网页登录态拿不到小程序的会话。

### v0.8：会议记录、妙记、纪要、OKR、考勤

- 会议：搜索会议记录、会议详情、进行中的会议列表、纪要与逐字稿（文字）、按会议或日程找妙记。
- 妙记：搜索、详情（摘要、待办、章节、逐字稿、关键词）、改标题、替换发言人、替换词、改摘要、待办增删改、申请权限。
- OKR：周期列表与详情、目标与关键结果的建、改、删、排序、权重、对齐、进展记录、评论、指标。
- 考勤：我的打卡记录。

**进展（2026-11-11，缺数据，受阻）。** 妙记的网页接口在 `/minutes/api` 下（`GET space/list` 带 `size`、`space_name`，`GET search` 带 `query`，单条妙记按 `objectToken` 取 `base_info_v2`、`subtitles_v2`、`summaries_v2`）；列表和搜索在 Lark 测试账号上返回 code 0，但两个测试账号都没有妙记，生成妙记要上传音视频（不在范围内），详情格式无法核对，所以没有实现。OKR 默认整个组织可见，建测试 OKR 会被别人看到；也没有 OKR 数据可读。考勤只在飞书测试租户上有（Lark 上 404），按"两个平台共有"的规则先跳过。

**更新（2026-12-23）。** `larkx-cli minutes fetch` 与库的 `Minutes` 能读妙记的逐字稿（`base_info_v2`、`subtitles_v2`，按 `object_token` 取），用一场分享给 Lark 账号的会议实测过。妙记的其他功能仍未做。

### v0.9：幻灯片、画板、思维笔记、妙搭

- 幻灯片：建、读、加删替换页面、历史、媒体。编辑同样依赖 v0.6 对协同通道的结论。
- 画板：导出图片、读节点、更新。
- 思维笔记：读、建节点。
- 妙搭：先按 v0.3 的可用性表确认认证方式。范围限于应用列表与详情、创建、HTML 发布与分享链接、云端生成会话、日志与指标、环境变量、协作者与角色、应用数据库与文件、自动化。git 凭据、OpenAPI 密钥这类面向开发者的部分不做。

**进展（2026-11-11，幻灯片、思维笔记和画板完成）。** 幻灯片，两个账号都实测完成：`doc import <文件.pptx>` 生成演示文稿，`doc fetch` 按页列出文字（`slide/pages/client_vars`，和 docx 同一种块结构），`doc slide-cp` / `slide-rm` / `replace` 复制、删除、修改页面（库的 `SlidesEditor`，和 docx 一样走 `slide/blocks/user_change`；细节写在 `src/domains/slides.ts` 文件头）。新页是复制已有的页，而不是按版式新建空白页，后者要逐个字段重建版式的占位形状。画板，两个账号都能读：`doc fetch` 把 docx 里的画板块显示为 `[画板](token)`，`doc whiteboard <token>` 列出节点（`GET whiteboard/block`）。画板也能编辑（2026-11-11 起，两个账号实测，在网页里核对过）：`doc whiteboard-add/text/move/rm` 与库的 `WhiteboardEditor`，可以加带文字的矩形、改文字、移动或改大小、删除节点。画板引擎只通过文档的 WebSocket（`ccm-frontier`，路径 `/api/whiteboard/user_change`）发这些操作，所以库每次调用开一条连接；连接的 access key 是对“我的空间”页面内嵌的 frontier 配置算 md5（细节写在 `src/domains/whiteboard.ts` 文件头）。服务端导出 PDF（`whiteboard/block/export`，类型 2）返回的是空白页；画板图片取自服务端渲染的预览图（`doc whiteboard-image`，即文档里显示的那张）。思维笔记，两个账号都实测完成：`doc import <文件.mm>` 从 FreeMind 文件生成（根主题被去掉，它的子主题成为最外层；标题取导入名），`doc fetch` 读成 Markdown 大纲（`mindnote/v2/client_vars`），`doc append` 把 Markdown 大纲加为主题，加在末尾或 `--under` 某个主题下面（库的 `MindnoteEditor`；`POST mindnote/v2/user_changes`，对主题树做 json0 操作，在飞书账号上观察网页得到，细节写在 `src/domains/mindnote.ts` 文件头）。不能导出（`mm`、`png` 都回 extension mismatch）。妙搭在 Lark 国际版没有入口，跳过。

## 暂缓项

能在"只涉及自己"的前提下做的都已完成。下面这些卡在测试条件或口径上，条件变了再由你发起。

| 项目 | 版本 | 卡在哪 | 怎样能继续 |
|---|---|---|---|
| 邮箱 | v0.7 | 两个测试账号都没开邮箱 | 给测试账号开通邮箱 |
| 审批 | v0.7 | Lark 租户不可用；飞书的审批中心在客户端小程序里，网页登录态拿不到它的会话 | 找到小程序取包和登录的办法，或改用官方 OpenAPI（要建应用） |
| 妙记（逐字稿以外）、会议记录与纪要 | v0.8 | 测试账号没有妙记，生成妙记要上传音视频（不在范围内） | 账号里有妙记可读（例如开一次只有自己的会并录制） |
| OKR | v0.8 | 建测试 OKR 默认全组织可见；也没有可读的 OKR | 同意在测试租户里建 OKR，或有一份可读的 OKR |
| 考勤、日程关联会议纪要、妙搭 | v0.8 / v0.5 / v0.9 | 只有飞书有，不符合"两个平台都有"的规则 | 放宽这条规则 |
| 会议室 | v0.5 | 两个测试租户都没配置会议室 | 租户里有会议室 |
| 推荐时间 | v0.5 | 服务端只回答整段时间忙不忙，没有忙碌区间 | 找到返回忙碌区间的接口 |
| 参会人与回复邀请、清单成员、协作者与空间成员；`group admin` / `group requests` 的实测 | v0.5 / v0.3 / v0.4 / v0.2 | 涉及他人 | 有一个愿意配合的测试账号 |
| 新建知识空间 | v0.4 | 通过 HTTP 新建回 920004103，网页自己的请求抓不到 | 抓到网页的真实请求 |
| 多维表格服务端筛选与搜索 | v0.6 | 只对按需加载的大表开放，测试租户的行数上限造不出这种表 | 有一张按需加载的大表可测 |
| 置顶的插入位置（`shortcut`） | v0.2 | `position` 的效果只能在真实账号上写入确认，会改动已有的置顶顺序 | 同意在测试账号上调整置顶 |
| 思维笔记导出 | v0.9 | 服务端对 `mm`、`png` 都回 extension mismatch | 找到网页导出用的请求 |

## 风险

- **登录态覆盖不全**：部分网页应用可能需要二次换票或独立登录，v0.3 的可用性表出来前，v0.4 以后的范围都是暂定。
- **协同通道**：决定了 v0.6 和 v0.9 的编辑能力能做到哪一步。
- **维护面**：网页接口随时可能改，没有文档。缓解办法：模块文件头注明接口来源与实测日期；透传命令兜底；协议管线可重跑。
- **风控**：个人账号大量调用写接口有风控风险。批量操作要节流；实测写操作只在自建的测试资源上做。
- **与 fork 版兼容**：新功能都是新增命令；只有 v0.2 给 fork 版已有的 `send`、`history` 加参数，默认行为不变，记进 `docs/compat.md`。
