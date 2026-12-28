# 与 fork 版（Python）的兼容性

[English](compat.md) | 简体中文

目标是**可直接替换**：命令、参数、标准输出、退出码、数据目录、`credentials.json`、`messages.db` 的表结构与内容格式都与 fork 版一致，调用方（如解析 `已发送 msg_id=…`、`OK …/EXPIRED …`、历史行首 position 的程序）不用改。

## 模块对照

fork 版的全部功能都已重写；新增功能见下面差异表的“新增”一行。

| 模块 | 原文件（fork 版） | 本仓库 | 验证 |
|---|---|---|---|
| 协议资产：网关包、长连接帧、全量网关定义、接口映射 | `larkx/proto/*.proto`、`lark_all_pb2.py`、`cmd_map.json` | `assets/`、`proto/proto.proto` | 由下面的管线重建；接口映射与原版逐字节一致，全量定义是原版的超集（多了以数组注册的命名空间，见差异表），`proto.proto` 在原版基础上补了编辑版本与 Markdown 字段（见下面的差异表） |
| 登录与凭证：扫码、cookie 导入、凭证校验 | `larkx/auth.py`、`region.py` | `src/auth.ts`、`src/region.ts` | 实测导入/校验/扫码初始化，凭证字段与原版一致 |
| 网关客户端与消息长连接 | `larkx/client.py` | `src/client.ts` | 实测发送 5 种消息、标已读、消息链接、搜索、拉历史、长连接收回显 |
| 消息解码（25 种类型）/ 请求构造 | `larkx/proto/decoders.py`、`builders.py` | `src/proto/` | 用原版 Python 生成的对照样本逐项比对 |
| 本地存储（SQLite / MySQL） | `larkx/storage/` | `src/storage/` | 同一套测试跑 SQLite 与 MySQL 8.4；读 Python 版的库输出逐字节一致 |
| 数字人（触发规则、会话队列、Claude Code 后端） | `larkx/agent/` | `src/agent/` | 单测（假的 claude 命令）；未用真实 Claude 端到端跑 |
| 命令行（fork 版的 14 个子命令） | `larkx/cli.py`、`main.py` | `src/cli/` | 只读命令与原版输出逐字节对比 |
| 资源下载 | `larkx/media.py` | `src/media.ts` | 实测下载的图片与原版逐字节一致 |
| 协议资产再生成管线 | `dev/proto_pipeline/` | `scripts/proto-pipeline/` | 同一批输入，`cmd_map.json`、`proto.binpb`、`core.binpb` 与原版逐字节一致；`schemas_all.json`、`lark_all.proto` / `.binpb` 多了以数组注册的命名空间（2026-10-13 曾全部逐字节一致） |
| 数字人链路演示 | `dev/demo_*.py` | `scripts/demo-agent.ts` | 默认只打印提示词，`--live` 才调真实后端 |

## 已逐字节核对

- `larkx-cli config`、`auth status`、`auth check`、`chats`、`sessions`、`messages`（含 `--json`、`--anchor`）、`history`（含 `--json`）、`api`（含原始字节的 `b'...'` 打印）、`search`、`self-chat`：同一份数据下两版输出相同（2026-10-13，读 Python 版写下的 `~/.larkx`）。
- 消息内容解码（18 种类型 + 解析失败文案）、推送帧解析、全部发送包构造与响应解码：`tests/parity.test.ts` 对照原版生成的样本。
- 入库格式：`content_data` 与 Python `json.dumps(ensure_ascii=False)` 一致（分隔符、转义、int64 不丢精度、浮点 `1.0`、字节换成 `<n bytes>`、截断到 2 万个字符）；时间列为 SQLAlchemy 的 `YYYY-MM-DD HH:MM:SS.ffffff`。
- 资源下载的文件、终端二维码字符画、agent 会话 id（uuid5）、协议资产与管线的全部中间产物（`proto.proto` 之后补的字段除外：`entities.Message` 的 `editVersion` / `editTimeMs`、`RichText` 的 `markdownIds`，以及随之重建的 `proto.binpb`、`core.binpb`；还有 2026-11-10 起管线多提取的数组命名空间，`schemas_all.json` 与 `lark_all.proto` / `.binpb` 因此多出这部分）。

## 有意保留的差异

| 方面 | fork 版 | 本仓库 | 原因 |
|---|---|---|---|
| 命令名 | `lark` | `larkx-cli`（用法、报错里的程序名也随之改变；子命令、参数、输出不变） | 和 fork 版的 `lark`、官方的 `lark-cli` 区分开，同一台机器上并存时不会调错 |
| protobuf map 字段的遍历顺序 | upb 哈希表槽位顺序（同一组键在各进程间固定，但与插入或线上顺序都无关） | 线上顺序 | 原顺序没有含义，复刻 upb 哈希表既脆弱又无收益。影响：`content_data` 里 map 字段的键顺序（JSON 语义不变）；系统消息摘要里多段文字的拼接顺序；同一推送包里多条消息的处理顺序；发送包里 map 条目的线上顺序（服务端不依赖） |
| 同一推送包里的多条消息 | 投递到另一个事件循环并发处理 | 按到达顺序串行处理 | 入库顺序确定，调用方按自增 id 读取时不会乱序 |
| 网络层错误文案 | requests 的异常文本（如 `HTTPSConnectionPool(...): Read timed out.`） | `网络请求失败(<host>): <原因>` | 运行时不同，文案无法一致；保留"网络"二字，调用方按"网络 / timed out"识别网络问题的规则仍然成立。HTTP 非 2xx 的文案（`400 Client Error: Bad Request for url: …`）与 requests 一致 |
| 网关报错的原因 | 只有 requests 的 `400 Client Error: …` | 文案不变，网关在响应里给了原因时在末尾附 ` (<原因>)`（`larkx-cli api` 与未捕获异常）；库里放在 `HttpError.reason` | 原因（如 `chat not in thread mode`）能直接说明是参数、权限还是会话类型的问题 |
| 未捕获的异常 | 打印 Python 调用栈，退出码 1 | 只打印一行 `<错误类型>: <消息>`，退出码 1 | 调用方通常取最后一行做提示，结果相同 |
| 日志行 | `时间 \| 级别 \| 模块:函数:行号 - 消息` | `时间 \| 级别 \| 模块 - 消息` | 只少了函数名与行号 |
| `.env` 的位置 | python-dotenv 从包所在目录向上找（可编辑安装时即仓库根） | 当前工作目录（Bun 自动加载） | 单文件可执行没有"包所在目录"；需要时在调用方的工作目录放 `.env` 或直接传环境变量 |
| 校验登录时连不上登录服务器 | 当作凭证失效：`auth check` 打印 `EXPIRED …`，其他命令提示重新登录 | 自动重试一次；仍连不上（含 5xx）时报网络异常（库里抛 `NetworkError`），退出码 1，不打印 `EXPIRED`，也不进入重新登录菜单 | 登录服务器偶尔超时，凭证其实有效，不该让人重新登录 |
| 没有凭证或凭证失效时的提示 | 只提示 `auth import`（没有凭证时，以及 `AuthExpired` 报错的最后一行）；会话被注销时两种方式都提 | 一律先提示扫码登录（`larkx-cli auth qr`），再附上 `auth import`，每条消息只说一次；生效的不是默认账号时，提示的命令带上 `--account <名字>`；`EXPIRED ` 前缀与退出码不变 | 扫码是推荐的登录方式，不用从浏览器复制 cookie；不带账号名的话，照着提示做会替换默认账号的登录 |
| `api` 遇到不认识的类型名 | 让人查 `docs/cmd_table.md` | 指向 GitHub 上的 `assets/cmd_map.json`，`larkx-cli api -h` 也写明 | 那张表不在本仓库里，只装了单文件的用户手上也没有源码 |
| 凭证失效时的交互菜单 | questionary 方向键选择（不可用时退回数字菜单） | 数字菜单 | 少一个交互依赖，选项与行为相同 |
| 库入口 | `larkx/__init__.py` 导出客户端、凭证、存储与 agent | 只导出 Node 与 Bun 都能运行的部分（凭证、客户端、长连接、资源下载、日志接口） | 存储与 agent 依赖 Bun，进程内嵌入（如 niuma）用不到它们；命令行照旧全部可用 |
| 长连接保活 | websockets 默认：握手 10 秒超时；协议层 ping 每 20 秒，20 秒无 pong 断开 | 握手 15 秒超时；应用层心跳每 30 秒，65 秒内收不到任何帧断开 | Node 的 WebSocket 没有协议层 ping；服务端对每次应用层心跳都回一帧，可据此判断连接是否还活着 |
| 断线重连 | 直接重连，断线期间的消息丢失 | 重连后按收件箱里有变动的会话补收断线期间的消息（会话消息与话题回复），按 msg_id 去重后入库并交给数字人 | 数字人不能漏掉有人找它的消息 |
| 数字人提示词 | `<message>` 里只有会话、发送者、时间与内容 | 回复别人（引用或话题回复）时多一行 `<quote>`，带被引用消息的发送者与原文；消息里有飞书 / Lark 文档链接（docx、知识库、思维笔记、幻灯片）时，用我的权限读出来，以 `<document url title [truncated]>` 的 Markdown 放在内容之后（最多 3 篇，每篇截到 8000 字，读不了的跳过）；两者都没有时与原版一致 | 只看到“可以”“同意”这类回复，数字人不知道对方在接哪句话；贴进来的链接到数字人那里什么都不剩（解码后的文字不含链接，与原版一致） |
| 表情事件 | 不处理表情推送 | 长连接解出表情变化（谁对哪条消息加 / 取消了哪个表情），`listen` 记日志；`LARKX_AGENT_REACTIONS=true` 时别人对我的消息的表情变化交给数字人（`<reaction>`）；`larkx-cli config` 多一项 `agent_reactions` | 把点赞当作“同意执行”这类轻量确认 |
| 发送失败 | 直接失败（`sendMsg` 返回 None） | 网络错误、5xx、拿不到消息 id 时用同一个消息 cid 自动重试 2 次（服务端按 cid 去重，不会发重）；仍失败才返回 null / 抛错，`SendUnconfirmed` 带回 cid | 数字人的回复不该因为一次网络抖动丢掉，也不能重试出两条 |
| Markdown 元素 | 富文本里的 MARKDOWN 元素（tag 49，机器人消息常用）不计入摘要；`content_data` 里没有 `markdownIds` | 摘要里按原文取出它的内容；`content_data` 的 `richText` 多出 `markdownIds` | 机器人发的 Markdown 消息，原版摘要为空，数字人看不到内容 |
| 撤回与编辑 | 长连接重推的同一条消息按重复忽略 | 消息带 `recalled` / `edited` 标记（只在为真时出现）；`listen` 把库里被撤回的消息内容换成 `[已撤回]`（`content_data` 清空），被编辑的换成新内容；排队中的撤回消息不再交给数字人，编辑过的换成新内容，已处理过的带 `<edited>true</edited>` 再交给它 | 对方撤回或改了问题，数字人不能还按旧内容回答 |
| 富文本消息里的图片 | 对富文本（POST）消息执行 `lark download` 报没有可下载资源 | `larkx-cli download <msg_id> -o <目录>` 把富文本消息里嵌的图片全部下到 `<目录>`，文件名为 `<msg_id>-<序号>` 加图片扩展名；本地库只存了 `<n bytes>` 占位时向服务端取消息拿图片 key | 大家常在文字里夹截图提问题（“这两处对不上[图片][图片]”），拿不到图就看不懂问题 |
| 推送消息的 `at_me` | 只看推送里服务端给的 @我 标记 | 服务端标记之外，也看富文本里被 @ 的人是不是当前账号（`decodePushMessages` 传入账号 id 时；不传时与原版一致） | 服务端标记会漏掉一部分按 id @ 我的消息（实测富文本、编辑过的消息常见），漏了数字人就不知道有人找它 |
| 命令权限 | 没有，所有命令都能执行 | 执行前按 `LARKX_ALLOW` / `LARKX_DENY` 或当前账号在 `permissions.json` 里的规则检查，不允许时退出码 126；规则配置有误时报错退出（退出码 1）。不配置时与原版一致。库的 `LarkClient.create` 可用 `permissions` 选项开启同一套检查（抛 `PermissionDenied`），不传时不检查 | 限定数字人能做什么，如只读、不拉人不撤回 |
| 子命令的权限项 | — | `cal get`、`task subtasks`、`task attach`、`task detach`、`task list-search`、`task sections` 有自己的权限项（`cal.get`、`task.attach` 等）；0.10.1 及以前依次按 `cal.agenda`、`task.get`、`task.update`、`task.update`、`task.lists`、`task.lists` 检查。**影响已有规则**：写了这四个名字之一的规则，在命令行和库里都不再管到上述子命令。`deny task.update` 不再拦 `attach` / `detach`；其余全拒、只 `allow task.get` 时不再放行 `subtasks`。要保持原来的效果，把新名字也写上。写分组（`query`、`modify`）、整个命令（`task`、`cal`）或 `*` 的规则不受影响 | 以前把这些命令写进规则会被当成不认识的名字，导致所有命令都报错 |
| 查找私聊 | `self-chat` 在会话不存在时到服务端新建 | `self-chat` 与 `history user:<user_id>` 只找已有的会话，没有会话或查找失败时报错退出（退出码 1），两种情况提示不同；有会话时输出不变。发送到 `user:<user_id>` 照旧会新建。库里 `findDirectChat` 只查找；`directChat`、`createChat`、`selfChat` 仍会新建，因此开启权限检查时按 `send` 检查（0.10.1 及以前，`directChat`、`createChat` 按 `search`，`selfChat` 按 `self-chat`）。**影响库里已有的规则**，两个方向都有。以前拒绝、现在放行：规则是 `deny search` 或 `deny query`（对 `directChat`、`createChat`），或 `deny self-chat` 或 `deny query`（对 `selfChat`），又没有规则拦住 `send`（`send`、`outbound` 或 `*`）时，这些方法现在会执行并新建会话；要继续拦就加上 `deny send`。以前放行、现在拒绝：只允许 `query` 加 `send-image` 时，`directChat` 会被拒，而命令行的 `larkx-cli send-image user:<user_id>` 仍可新建会话 | 读取不该改动任何东西：以前只允许 `local`、`query` 的规则也会让它们新建会话 |
| 多账号 | 一个数据目录（`LARKX_HOME`）一个账号 | 默认账号仍是 `LARKX_HOME` 本身；其他账号在 `LARKX_HOME/accounts/<名字>/`，用全局参数 `--account`、`LARKX_ACCOUNT` 或 `larkx-cli account use`（记在 `LARKX_HOME/current-account`）选择；`larkx-cli account list/current/use/rm` 管理。都不用时与原版一致 | 一份安装跑多个账号，每条命令可指定账号，不用来回改 `LARKX_HOME` |
| 新增 | — | `larkx-cli --version`（版本与构建 commit）；`larkx-cli permissions`；`larkx-cli send-image` / `send-file`、`larkx-cli get`、`larkx-cli thread`、`larkx-cli members`、`larkx-cli users`、`--names`、`larkx-cli recall` / `edit` / `react` / `reactions`、`larkx-cli search-messages`、`larkx-cli send --md` / `edit --md`、`larkx-cli unread`、`history --since/--until`、发送命令的 `--cid`、`larkx-cli read-status`、`larkx-cli forward`、`larkx-cli group`、`larkx-cli flag` / `flags`、`larkx-cli pin` / `pins` / `shortcut`、`larkx-cli tags`、`larkx-cli schedule` / `scheduled`、`larkx-cli translate`、触发规则 `LARKX_TRIGGER_INCLUDE_TAGS`（`larkx-cli config` 的 triggers 多一项 `include_tags`），库的 `getMessages` / `threadMessages` / `chatMembers` / `userNames`、`recallMessage` / `editMessage` / `addReaction` / `removeReaction` / `reactions` / `searchMessages` / `unreadChats` / `unreadMessages` / `unreadMentions` / `historyRange` / `positionAt` / `readStates` / `myReadStates` / `forwardMessage` / `createGroup` / `addMembers` / `removeMembers` / `updateGroup` / `flagMessages` / `flagChats` / `flags` / `pinMessage` / `unpinMessage` / `chatPins` / `shortcuts` / `addShortcuts` / `removeShortcuts` / `feedGroups` / `feedGroupChats` / `scheduleMessage` / `scheduledMessages` / `rescheduleMessage` / `cancelScheduledMessage` / `translateText` / `translateMessages`（这些新接口拉回的消息按被 @ 名单算 `at_me`；`history` 仍与原版一致，拉取的消息 `at_me` 为 false），库的 `sendMessage` 支持图片与文件、`uploadImage` / `uploadFile`；库的 `setLogSink`、`LarkClient.create` 的 `permissions` 选项与 `PermissionDenied`、`recentChats`（收件箱里某时刻之后有变动的会话）、`connectWebsocket` 的 `onOpen` 与 `onReaction` | 单文件构建没有 git 仓库可查 commit；嵌入别的进程时日志由宿主接管，并在重连后据此补收断线期间的消息；其余为数字人需要的能力（发附件等） |
| 全量网关定义包含带版本号的命名空间 | 原版提取只认 `register("ns", ...)`，以数组注册的命名空间（`im.v1`、`todo.v1`、`calendar.v1`、`media.v1`、`feed.v1`、`search.common` 等）有 cmd 号却没有定义 | 管线也提取数组命名空间，并在合并文件里按路径嵌套；`lark_all.binpb` 从 2.4MB 增到 4.1MB（按需加载，约 220ms / +140MB） | 后续领域（任务、日历、消息里的文件夹等）需要这些定义；原有能力不受影响 |
| v0.2 新增 | — | `send` / `send-image` / `send-file` / `schedule` / `history` 的 `<chat_id>` 可写 `user:<user_id>`；`search-messages` 的 `--at-me` / `--at` / `--attachment` / `--chat-type` / `--sender-type` / `--exclude-sender-type` 过滤，关键词改为可省略；`larkx-cli user`、`larkx-cli search-users`、`larkx-cli search-bots`、`larkx-cli chat-search`、`larkx-cli chat-list`、`larkx-cli group info`；库的 `searchUsers` / `searchBots` / `searchChats` / `userProfile` / `chatList` / `chatInfo` / `directChat` 与 `searchMessages` 的新选项；`send-video` / `send-audio`、`send --md` 的内嵌图片与 `--attach`、`forward --thread`、`history --order/--reactions`、`larkx-cli mute`、`group nickname/admins/admin/moderation/requests/link`、`tags --create/--rename/--delete/--add/--remove`；库的视频 / 语音 / Markdown 图片 / 附件内容，`forwardThread`、`setMuted`、`setGroupNickname`、`chatAdmins`、`updateAdmins`、`setPostPermission`、`joinRequests`、`handleJoinRequest`、`chatShareLink` 与会话标签的增删改方法。权限项 `tags` 拆成 `tags.list` / `tags.edit`（写 `tags` 的规则仍同时匹配两者） | agent 按 user id 找人、查 @自己的消息、要人和群的详情；`user:` 以前不是合法的 chat id，原有用法行为不变 |
| v0.3 新增 | — | `larkx-cli web` 与库的 `WebSession`（用登录态调租户域名下网页应用的接口）；命令行入口支持命令组（`larkx-cli <领域> <动作>`），供后续领域使用；`larkx-cli task` 与库的 `Tasks`（含 `listTasks`、提醒、`attach` / `detach`、清单搜索、放进移出清单与分组）；`larkx-cli doc` 与库的 `Docs`、`DocComments`、`DocPermissions`、`DocEditor`、`DocHistory`、`MindnoteEditor`、`SlidesEditor`、`WhiteboardEditor`；`larkx-cli wiki` 与库的 `Wiki`；`larkx-cli base` 与库的 `Base`；`larkx-cli sheet` 与库的 `Sheets`；`larkx-cli cal`（含 `search`、`busy` 与重复日程）、库的 `Calendar` 与 `LarkClient.command`；权限分组 `destroy`；`larkx-cli folder`、库的 `listFolder` / `unpackArchive` 与 `LarkClient.listFolder` | IM 以外的网页应用（云文档、日历、妙记、OKR）走 HTTP + JSON，不走网关 |
| v0.8 新增 | — | `larkx-cli minutes fetch` 与库的 `Minutes` | 需求常常在会议妙记里，其他命令都读不了 |
