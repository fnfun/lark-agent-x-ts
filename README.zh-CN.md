# lark-agent-x-ts

[English](README.md) | 简体中文

飞书 / Lark 网页版消息通道的 TypeScript 实现：以个人账号扫码登录，长连接接收全部消息并入库，以本人身份发消息、标已读、生成消息链接、调任意网关接口，可选接入本地 Claude Code 做"数字人"自动回复。用 Bun 打包成**单文件可执行**；库入口可在 Node 进程内嵌入。

## 安装与构建

需要 [Bun](https://bun.sh) ≥ 1.3。

```bash
bun install
bun run build                 # → dist/larkx-cli（当前平台的单文件可执行，约 64MB）
bun run build:all             # → dist/larkx-cli-bun-<平台>：macOS arm64/x64、Linux arm64/x64、Windows x64
bun src/cli/main.ts <命令>    # 或直接从源码运行
```

x64 目标用的是 Bun 的 `baseline` 构建（不要求 AVX2，老 CPU 与转译环境也能跑）。为什么选 Bun 见 [docs/adr/0001-bun-single-binary.md](docs/adr/0001-bun-single-binary.zh-CN.md)。

把 `dist/larkx-cli` 放进 PATH 即可。`larkx-cli --version` 打印版本与构建 commit。

## 命令

| 命令 | 说明 |
|-------|------|
| `larkx-cli auth qr` | 扫码登录（推荐；`--region lark` 登录 Lark 国际版） |
| `larkx-cli auth import` | 粘贴 cookie 登录 |
| `larkx-cli auth check` / `status` | 校验凭证是否过期 / 查看凭证概况 |
| `larkx-cli account list` / `current` / `use <名字>` / `rm <名字> --yes` | 本机的账号（`*` 为本次生效的；`--json`）/ 打印本次生效的账号 / 切换之后命令默认用的账号 / 删除账号的数据目录，见[多账号](#多账号) |
| `larkx-cli send <chat_id> <text>` | 发送消息（`--root` 回复进话题，`--reply <msg_id>` 引用回复，`--links` 把 `[文字](url)` 发成超链接，`--md [--title]` 发 Markdown（客户端按 Markdown 渲染；`![说明](src)` 里写图片 key、http(s) 地址或相对当前目录的路径时，自动上传并在正文里显示；`--attach <路径,...>` 把文件放进消息的附件区），`--post [--title]` 发 HTML 富文本，`--rich <json\|@file>` 发结构化富文本；`--cid` 指定幂等键，同一个 cid 重发不会发重）。凡是要发往或读取 `<chat_id>` 的命令（`send`、`send-image`、`send-file`、`schedule`、`history`），都可以写 `user:<user_id>` 表示与该用户的私聊：发送时没有会自动创建，`history` 只读已有的，没有时报错 |
| `larkx-cli send-image <chat_id> <路径>` / `send-file` / `send-video` / `send-audio` | 发送图片 / 文件 / MP4 视频（`--cover <图片>` 指定封面） / 语音（Ogg/Opus，即客户端录音的格式）；本地文件自动上传，时长从文件读取；同样支持 `--root`、`--reply` |
| `larkx-cli schedule <chat_id> <text> --at <时间>` / `larkx-cli scheduled <chat_id>` | 定时发送（`--at 10m`、`--at "2026-10-15 09:30"`，`--md`；每个会话同时只能有一条待发）/ 列出待发的定时消息（`--cancel`、`--reschedule` 配合 `--at`） |
| `larkx-cli translate <文本>` | 翻译文本（`--to en`，默认 zh）；`--msg` 时参数是消息 id，翻译这些消息 |
| `larkx-cli forward <msg_id> <chat_id...>` | 把一条消息转发到一个或多个会话（`--thread` 时 `msg_id` 是话题根消息，转发整个话题） |
| `larkx-cli group info <chat_id>` / `create <群名>` / `add` / `remove` / `rename` | 群信息（群主、人数、描述、我的身份、发言权限，`--json`）、建群（`--members`、`--desc`、`--topic` 建话题群）、拉人、移出、改群名或描述；`nickname <chat_id> [昵称]` 设置或清除我的群昵称，`admins` / `admin <chat_id> <user_id...>`（`--remove <ids>`）查看与设置管理员，`moderation <chat_id> anyone\|admins\|whitelist`（`--add` / `--remove`）设置发言权限，`requests <chat_id>` 列出入群申请（`--approve` / `--reject <ids>` 处理），`link <chat_id>`（`--days`、`--forever`）取入群分享链接 |
| `larkx-cli pin <chat_id> <msg_id>` / `larkx-cli pins <chat_id>` | Pin 消息（`--remove` 取消） / 列出会话里被 Pin 的消息 |
| `larkx-cli shortcut [chat_id,...]` | 在会话列表里置顶会话（`--remove` 取消，不带参数列出已置顶的） |
| `larkx-cli tags [标签]` | 会话标签（分组）：列出标签，或列出某标签里的会话；`--create <名字>`、`--rename <新名字>`、`--delete`、`--add` / `--remove <chat_id,...>` 管理标签（只影响自己） |
| `larkx-cli mute <chat_id...>` | 会话免打扰（只影响自己）；`--remove` 恢复提醒，`--at-all` 连 @所有人 一起屏蔽或恢复 |
| `larkx-cli flag <msg_id...>` / `larkx-cli flags` | 标记消息（`--chat` 标记会话，`--remove` 取消） / 列出我的标记 |
| `larkx-cli recall <msg_id...>` / `larkx-cli edit <msg_id> <text>` | 撤回消息 / 编辑自己发的文本或富文本消息（`--links`、`--rich`） |
| `larkx-cli react <msg_id> <表情>` / `larkx-cli reactions <msg_id...>` | 加表情回复（如 `THUMBSUP`、`DONE`，`--remove` 去掉） / 查看消息上的表情 |
| `larkx-cli read-status <chat_id> <msg_id...>` | 消息的已读情况：已读/未读人数与未读名单（发送方视角，`--names`）；`--me` 看我自己是否读过 |
| `larkx-cli read <chat_id> <msg_id...>` | 把消息标为已读（同客户端看过；话题回复按话题标记） |
| `larkx-cli message-link <chat_id> <msg_id...>` | 生成官方消息链接（单条定位到该消息；多条为合并链接） |
| `larkx-cli self-chat` | 打印与自己的会话 chat_id（还没有或查找失败时报错；用 `larkx-cli send user:<自己的 user_id> <内容>` 给自己发第一条消息就会建立） |
| `larkx-cli listen` | 常驻：长连接收消息入库；断线重连后自动补收断线期间的消息（含话题回复）；对方撤回或编辑消息时同步更新本地库；表情变化记日志 |
| `larkx-cli listen --agent`（或 `bun run agent`） | 常驻：收消息并接本地 coding agent 自动回复；消息里的飞书 / Lark 文档链接会用你的权限读出来放进提示词（最多 3 篇，每篇截到 8000 字） |
| `larkx-cli messages <chat_id>` | 读本地消息记录（`--anchor` 只看话题，空串只看主会话） |
| `larkx-cli history <chat_id>` | 拉历史消息（`--save` 入库；`--since` / `--until` 按时间范围取最新的 `--count` 条，如 `--since 2h`、`--since 2026-10-01`；`--order desc` 新的在前，`--reactions` 同时列出表情回复） |
| `larkx-cli get <msg_id...>` | 按 id 取消息（可跨会话；也可以给消息链接 `applink…/client/message/link/open?token=…`；`--save` 入库，`--json`） |
| `larkx-cli thread <root_id>` | 拉取一个话题：根消息加最近的回复（也可以给分享的话题或话题里某条消息的消息链接；`--count`、`--save`、`--json`） |
| `larkx-cli download <msg_id> -o <路径>` | 下载消息里的图片/文件（本地没有该消息时向服务端取）；富文本消息的 `-o` 是目录，里面嵌的图片全部下载到这里 |
| `larkx-cli folder <msg_id>` | 列出文件夹消息里的文件，或压缩包文件消息（zip 等，由服务端解压）里的内容；`--path a/b` 只列子文件夹，`-r` 连同各级子文件夹，`--json`；其中的文件用 `larkx-cli download <msg_id> --key <key> --chat <chat_id>` 下载 |
| `larkx-cli api <类型名> '<json>'` | 调任意网关接口（类型名见 `assets/cmd_map.json`） |
| `larkx-cli task <动作>` | 任务：`list`（`--done`、`--all`；`--list <guid>` 按清单里的顺序列出清单里的任务，带分组）、`search <关键词>`、`get <guid...>`（描述、截止、提醒、负责人、关注人、所属清单、父任务、附件）、`subtasks <guid>`、`create <标题>`（`--desc`、`--due`、`--all-day`、`--assignees`、`--followers`、`--parent`、`--list`、`--remind <截止前分钟数>`）、`update <guid>`（`--title`、`--desc`、`--due` / `--remind`（`none` 清除）、`--assignees` / `--followers` 整体替换）、`attach <guid> <路径...>` / `detach <guid> <token...>`（附件用 `larkx-cli doc download <token>` 下载）、`complete <guid...>`（`--reopen` 重开）、`delete <guid...>`、`comment <guid> <内容>`、`comments <guid>`，任务清单 `lists` / `list-search <关键词>` / `list-create <名字>` / `list-delete <guid>`、`list-add <清单> <guid...>`（`--section`；已在清单里的移到该分组）/ `list-remove <清单> <guid...>`，分组 `sections <清单>` / `section-add <清单> <名字>` / `section-rename <清单> <分组> <名字>` / `section-rm <清单> <分组>`（里面的任务回到默认分组）；列出类的动作支持 `--json`。`larkx-cli task -h` 列出全部动作 |
| `larkx-cli doc <动作>` | 云文档与云盘：`search <关键词>`、`ls [文件夹]`（我的空间或某个文件夹；第一列是节点 token）、`create <名字>`（`--type docx\|doc\|sheet\|base\|mindnote\|folder`、`--folder`）、`import <路径>`（Markdown / 文本 / Word 成文档，Excel / CSV 成表格，FreeMind `.mm` 成思维笔记，PowerPoint `.pptx` 成幻灯片；`--name`、`--folder`）、`rm <token...>`（移到回收站）、`fetch <链接\|obj_token>`（docx 转 Markdown：标题、列表、待办、引用、代码、表格、行内样式和链接，@人显示为 `@名字`、@文档显示为链接；思维笔记转大纲，幻灯片按页取文字）、`append <文档> [markdown]` / `write <文档> [markdown]`（在末尾追加 Markdown，或替换标题以下的正文；`write` 只支持 docx，`append` 支持 docx 和思维笔记，其他类型在写入前报错；支持表格和单独成行的图片 `![说明](路径或网址)`；也可 `--file` 或标准输入，以 `-` 开头的文本前加 `--`；对思维笔记 `append` 把 Markdown 大纲加为主题，`--under <主题>` 加在该主题下面，带删除线或勾选的条目记为已完成）、`whiteboard <token>`（列出画板上的节点：id、文字、位置和大小；`fetch` 里 docx 的画板显示为 `[画板](token)`；`--json`）、`whiteboard-image <token>`（下载服务端渲染的画板预览图；`-o`）、`whiteboard-add <token> <文字>`（加一个带文字的矩形；`--x` / `--y` / `--width` / `--height`）/ `whiteboard-text <token> <node_id> <文字>` / `whiteboard-move <token> <node_id>` / `whiteboard-rm <token> <node_id...>`、`attach <文档> <路径...>`（把本地文件作为附件加到末尾；`fetch` 里显示为 `[文件名](文件 token)`，可交给 `download`）、`replace <文档> <查找> <替换为>`（保留原格式；幻灯片也可以，`--page` 只改一页）、`slide-cp <幻灯片> <页>`（连同备注复制一页，`--at` 指定位置，默认放最后）/ `slide-rm <幻灯片> <页...>`、`history <文档>`（docx 的历史记录，新的在前：版本号、时间、类型、编辑者；`--limit`；最近的编辑要过几分钟才出现）、`history-fetch <文档> <版本号>`（docx 在这条记录时的内容，输出 Markdown）、`revert <文档> <版本号>`（还原到这条记录；还原本身也记一条，可以同样还原回来）、`rename <文档> <新名字>`、`mv <token...> [--to 文件夹]`、`cp <文档>`（`--name`、`--folder`）、`trash` / `restore <token...>`、`upload <路径>`（不限大小；`--replace <文件>` 作为那个文件的新版本上传，Markdown 文件就这样改）/ `download <文件>`（`-o`）/ `cat <文件>`（把文本或 Markdown 文件输出到标准输出）/ `diff <文件> <本地文件>`（与本地草稿比较，格式同 `diff -u`；有差异时退出码为 1）、`export <文档>`（docx 导出 docx / pdf / md，表格导出 xlsx；`--format`、`-o`）、`comments <文档>` / `comment <文档> <内容>`（全文评论；`--quote <文字>` 评论 docx 里第一次出现的这段文字）/ `reply <文档> <comment_id> <内容>` / `resolve <文档> <comment_id>`（`--reopen`）/ `comment-rm`、`sharing <文档>`（链接分享范围和协作者）/ `set-link <文档> closed\|tenant-view\|tenant-edit\|anyone-view\|anyone-edit`。`<文档>` 是链接（知识库链接也行），或 obj_token 加 `--type`（默认 docx）；列出类的动作支持 `--json` |
| `larkx-cli base <动作>` | 多维表格：`tables <表格>`、`fields <表格>`、`views <表格>`、`records <表格>`（`--limit`、`--view <id>`、`--where '字段=值;...'`、`--search <文字>` 任一字段含有该文字，不分大小写；两者都是读完整张表后在本地筛选，再按 limit 截断）、`add <表格> <字段=值...>`、`set <表格> <record_id> <字段=值...>`（值留空为清空）、`rm <表格> <record_id...>`、`field-add <表格> <名字>`（`--type text\|number\|select\|multiselect\|date\|checkbox\|person\|url\|link\|attachment\|formula\|lookup`，`--link-table` 关联到别的数据表；人员单元格填 user_id、关联单元格填 record_id，多个用逗号分隔；公式用 `--formula '[单价]*[数量]'`，本表字段写成 `[字段名]`；查找引用用 `--from <数据表> --take <字段> --match '对方字段=本表字段;...'`（`!=` 为不等于，全部满足），`--rollup values\|sum\|count\|average\|max\|min\|unique\|unique-count`；公式和查找引用的值由服务端计算，`records` 读出计算结果）、`attach <表格> <record_id> <字段> <路径...>`（把文件上传到附件字段，加在已有附件后面；读取时附件显示为文件名）、`field-rm <表格> <字段>`（按 id 或名字；主字段不能删）、`view-add <表格> <名字>`（`--type grid\|kanban\|form\|gallery\|calendar\|gantt`；看板按单选字段分组，`--group`；日历和甘特用日期字段，`--start` / `--end`）/ `view-rm <表格> <视图>`（按 id 或名字；至少留一个）、`view-sort` / `view-group <表格> [字段[:desc]...]` 和 `view-filter <表格> [条件...]`（`字段=值`、`!=`、`~` 包含、`!~`、`>`、`<`；`=` / `!=` 后面留空为 为空 / 不为空；`--or`；不给为取消；`--view` 默认当前视图；由网页按设置展示，`records --view` 仍是服务端给的顺序）、`table-add <表格> <名字>`（带一个文本主字段，`--primary` 指定名字，和一个表格视图）/ `table-rm <表格> <table_id>`（移到多维表格的回收站；至少留一张）。单选填选项名（没有的会新建），多选用逗号分隔，日期填 `2026-11-20` 或 `2026-11-20 18:30`。`<表格>` 是链接（会用上其中的 `?table=`）、知识库链接或 token；`--table` 指定数据表；列出类的动作支持 `--json` |
| `larkx-cli sheet <动作>` | 电子表格：`tabs <表格>`、`read <表格>`（按行输出、单元格用 Tab 分隔，或 `--csv` 输出 CSV；`--range A1:C10`；公式有存下的计算结果时取结果，否则显示 `=公式`，网页里输入的和 `write` 写入的公式都不存结果，由网页打开时计算）、`write <表格> <A1=值...>`（数字文本写成数字，值留空为清空，值以 `=` 开头为公式，如 `C1==SUM(A1:B1)`，可以用 `数据!A1` 或 `'数据'!A1` 引用其他工作表）、`append <表格> <行...>`（追加到最后一行有内容的行下面；单元格按 `--sep` 分隔，默认 `,`；或 `--csv <文件>`，`--csv -` 读标准输入）、`replace <表格> <查找> <替换为>`（在工作表的单元格里替换，跳过公式单元格；`--tab`）、`style <表格> <区域>`（`--bold` / `--italic` / `--underline` / `--strike on\|off`，`--color` / `--background #rrggbb`，`--align left\|center\|right`，`--size`，`--format` 数字格式，如 `0.00%`，`--border all\|outer\|none` 和 `--border-color` 设置边框）、`merge <表格> <区域>`（保留左上角的内容；`--undo` 取消区域内的合并）、`tab-add <表格> <名字>`（`--at`，默认放最后）/ `tab-rm <表格> <名字>`（至少留一个；删掉后约半分钟内 `tabs` 仍会列出它）、`insert-rows` / `delete-rows <表格> <行号>` 和 `insert-cols` / `delete-cols <表格> <列>`（行号从 1 开始，列用字母；`--count` 默认 1；插入在指定行列之前）。`<表格>` 是链接、知识库链接或 token；`--tab` 按名字指定工作表 |
| `larkx-cli wiki <动作>` | 知识库：`spaces`（个人文档库在前）、`ls <space_id> [父页面]`（一级页面或某页的子页面）、`get <页面>`、`create <space_id> <标题>`（`--parent`、`--type docx\|sheet\|base\|mindnote`）、`rename <页面> <标题>`、`mv <页面> <父页面>`（连同子页面，可跨空间）、`cp <页面>`（`--parent`、`--title`）、`rm <页面>`（连同子页面，进空间回收站）。`<页面>` 是知识库链接或 wiki_token；读正文用 `doc fetch <知识库链接>` |
| `larkx-cli minutes fetch <妙记链接>` | 妙记：读取整篇识别文字，每段带时间点和说话人（`--json`）；所有者没开放导出时会注明 |
| `larkx-cli cal <动作>` | 日历：`calendars`、`agenda`（默认今天；`--days`、`--since` / `--until`、`--calendar`；重复日程每一次都列出，标 `(重复)`）、`get <key>`（含描述）、`search <关键词>`（标题、描述、地点、参与人；`--since` / `--until`）、`busy <user_id...> --start <时间>`（`--end` 默认一小时后；这些人在这段时间里有没有日程，只看忙闲）、`create <标题> --start <时间>`（`--end` 默认一小时后；`--desc`、`--location`、`--all-day`、`--rrule FREQ=WEEKLY;COUNT=4`；不邀请他人、不发通知）、`update <key>`（`--title`、`--start`、`--end`、`--desc`、`--location`）、`delete <key...>`（重复日程整组删除；`--at <那一次的开始时间>` 配 `--scope this\|future\|all` 删这一次或这一次及以后）；列出类的动作支持 `--json` |
| `larkx-cli web <METHOD> <路径> ['<json>']` | 用登录态调租户域名下网页应用的接口（如 `larkx-cli web GET /space/api/user/`；`--query '<json>'`），会先打开对应应用的入口页拿到它的 cookie。哪些应用可用见 `src/web.ts` 文件头 |
| `larkx-cli chats` / `larkx-cli sessions` | 会话列表 / agent 会话表 |
| `larkx-cli search <关键词>` | 搜索用户/群 |
| `larkx-cli search-messages [关键词]` | 跨会话搜消息（`--chat`、`--from`、`--since`/`--until`：`3d`、`2026-10-01` 或时间戳；`--at-me`（含 @所有人）、`--at <user_id,...>`、`--attachment image,video,file,link,folder`、`--chat-type group\|p2p`、`--sender-type` / `--exclude-sender-type user\|bot`；`--limit`、`--json`）。给了过滤条件时可以不带关键词 |
| `larkx-cli unread` | 有未读的会话；`--chat <id>` 看某会话的未读消息，`--at` 只看各会话里 @我 的未读消息（`--since`、`--names`、`--json`） |
| `larkx-cli user <user_id>` | 个人资料卡：名字以及部门、邮箱、状态等可见字段（`--json`；有哪些字段取决于租户设置与可见范围） |
| `larkx-cli search-users [关键词]` / `larkx-cli search-bots [关键词]` | 搜人（`--chatted`、`--exclude-external`、`--resigned`、`--enterprise-email`、`--ids`） / 搜机器人与智能体（`--chat`、`--chatted`）；`--limit`、`--json` |
| `larkx-cli chat-search [关键词]` / `larkx-cli chat-list` | 按群名或成员搜群（`--member <user_id,...>`、`--mode group\|topic`、`--sort active\|created\|members`） / 从服务端列出会话列表，最近活跃在前（`--type p2p\|group\|topic`、`--exclude-muted`；私聊显示对方名字）；`--limit`、`--json` |
| `larkx-cli members <chat_id>` / `larkx-cli users <user_id...>` | 会话成员（id、名字、user/bot） / 批量查用户名字；`history`、`get`、`thread` 加 `--names` 时发送者显示为名字 |
| `larkx-cli config` | 查看生效配置 |
| `larkx-cli permissions` | 每个命令归哪个权限分组、现在能否执行（`--json`）；`edit` 在终端里交互编辑当前账号的规则，`clear` 清除，见[命令权限](#命令权限) |

## 配置

全部有默认值，用环境变量或当前目录的 `.env` 覆盖（Bun 启动时自动加载）：

```bash
LARKX_REGION=feishu          # feishu(飞书国内版) | lark(Lark 国际版)；只影响还没有凭证时的首次登录
LARKX_HOME=~/.larkx          # 数据目录：credentials.json、messages.db、permissions.json、login_qr.png（默认账号的；其他账号在 accounts/<名字>/ 下）
LARKX_ACCOUNT=              # 用哪个账号执行；留空=取 `larkx-cli account use` 选定的，再没有就用默认账号
LARKX_STORAGE_URL=           # 留空=SQLite(LARKX_HOME/messages.db)；MySQL 填 mysql+pymysql://<user>:<password>@<host>:3306/<db>
LARKX_CONTEXT_SCOPE=anchor   # agent 上下文边界: anchor(会话+话题) | chat(会话) | global(全部共享)
LARKX_AGENT_BACKEND=claude   # claude | none
LARKX_SYSTEM_PROMPT=         # 数字人系统提示词，留空用内置默认
LARKX_MARK_READ=true         # 收到消息自动标已读；false 时由调用方在需要时 `larkx-cli read`
LARKX_AGENT_REACTIONS=false  # 别人对我的消息加/取消表情时交给数字人（如把点赞当作同意执行）
LARKX_DENY=                  # 拒绝执行的命令与分组，LARKX_ALLOW 为允许的，见下面的命令权限
LARKX_OWN_DOCS_ONLY=false    # true 时编辑文档只限自己创建的，见下面的命令权限
LARKX_TRIGGER_PREFIX=        # 只把以此前缀开头的消息交给 agent；另有 LARKX_TRIGGER_CHAT_TYPES / _INCLUDE_CHATS / _EXCLUDE_CHATS / _INCLUDE_SENDERS / _INCLUDE_TAGS（会话标签名或 id）/ _KEYWORDS / _GROUP_AT_ONLY
```

凭证不放 `.env`，用 `larkx-cli auth qr` / `larkx-cli auth import` 管理。

### 多账号

每个账号一个数据目录（凭证、消息库、权限规则、agent 会话）。默认账号就是 `LARKX_HOME` 本身，与单账号时完全一样；其他账号在 `LARKX_HOME/accounts/<名字>/`。名字可用字母、数字、`_`、`.`、`-`，`default` 指默认账号。

```bash
larkx-cli --account work auth qr --region lark   # 登录一个新账号（登录时建目录）
larkx-cli --account work chat-list               # 指定账号执行一条命令
larkx-cli account use work                       # 之后的命令默认用它
larkx-cli account list                           # 列出所有账号，* 为本次生效的
larkx-cli account use default                    # 切回默认账号
```

- 生效的账号：`--account`（写在命令名前）> `LARKX_ACCOUNT` > `larkx-cli account use` 选定的（记在 `LARKX_HOME/current-account`）> 默认账号。一次运行从头到尾用同一个账号，它启动的进程也是：`larkx-cli listen` 背后的 agent 调 `larkx-cli` 时沿用同一账号，期间 `account use` 切换也不影响。
- 已有的数据目录可以链接进来当作一个账号：`ln -s ~/.larkx-feishu ~/.larkx/accounts/feishu`，之后 `larkx-cli account rm` 只删链接。
- `LARKX_STORAGE_URL` 配了 MySQL 时所有账号共用那个库；要分开就给每个账号单独设 `LARKX_STORAGE_URL`。
- 库也按同一规则：`new LarkAuth()` 不传路径时读本次生效账号的凭证。

### 命令权限

每个命令都可以单独或按分组允许 / 拒绝执行，用来限定数字人能做什么（`listen --agent` 起的 agent 调的也是 `larkx-cli`，与你共用同一份规则）。不配置时全部允许。作为库使用时同一套规则也能开启，见[作为库使用](#作为库使用)。

| 分组 | 包含 |
|---|---|
| `local` | 只读本机数据：`auth status`、`account list` / `current`、`config`、`chats`、`sessions`、`messages`、`permissions`（查看） |
| `query` | 只读飞书数据：`auth check`、`history`、`get`、`thread`、`search`、`search-messages`、`search-users`、`search-bots`、`chat-search`、`chat-list`、`unread`、`members`、`users`、`user`、`group` 的 `info` / `admins` / `requests`（列出）、`task` 的列出与查看（`list`、`search`、`get`、`subtasks`、`comments`、`lists`、`list-search`、`sections`）、`doc search` / `ls` / `fetch` / `cat` / `diff` / `whiteboard` / `whiteboard-image` / `history` / `history-fetch` / `trash` / `download` / `export` / `comments` / `sharing`、`wiki spaces` / `ls` / `get`、`base tables` / `fields` / `views` / `records`、`sheet tabs` / `read`、`minutes fetch`、`cal calendars` / `agenda` / `get` / `search` / `busy`、`reactions`、`read-status`、`pins`、`flags`、`tags`（列出）、`translate`、`message-link`、`self-chat`、`download`、`folder`，以及 `scheduled`、`shortcut` 的列出 |
| `outbound` | 发出新消息：`send`、`send-image`、`send-file`、`send-video`、`send-audio`、`schedule`、`forward`、`task create` / `comment`（负责人、关注人会收到通知）、`doc comment` / `reply`，以及 `scheduled` 的取消与改时间 |
| `modify` | 改动已有消息或别人看得见的状态：`recall`、`edit`、`react`、`pin`、`read`、`group nickname`、`task update` / `complete` / `attach` / `detach` / `list-add` / `list-remove` / `section-add` / `section-rename` / `section-rm`、`doc rename` / `resolve` / `append` / `attach` / `slide-cp` / `whiteboard-add` / `whiteboard-text` / `whiteboard-move` / `write` / `replace` / `revert`、`wiki rename`、`base add` / `set` / `attach` / `field-add` / `view-add` / `view-sort` / `view-group` / `view-filter` / `table-add`、`sheet write` / `append` / `replace` / `style` / `merge` / `insert-rows` / `insert-cols` / `tab-add` |
| `organize` | 只影响自己的整理：`flag`、`mute`、`task list-create`、`doc create` / `import` / `mv` / `cp` / `restore` / `upload`、`wiki create` / `mv` / `cp`、`cal create` / `update`，以及 `shortcut` 的置顶与取消、`tags` 的增删改 |
| `manage` | 群管理：`group` 的 `create` / `add` / `remove` / `rename` / `admin` / `moderation` / `link`，以及 `requests` 的同意与拒绝；文档凭链接谁能打开（`doc set-link`） |
| `destroy` | 删除：`task delete`、`task list-delete`（相关的人都看不到了）、`doc rm`（移到回收站）、`doc comment-rm`、`doc slide-rm`、`doc whiteboard-rm`、`wiki rm`、`base rm` / `field-rm` / `view-rm` / `table-rm`, `sheet delete-rows` / `delete-cols` / `tab-rm`、`cal delete` |
| `system` | 账号与进程级：`auth` 的 `qr` / `import`、`account use` / `rm`、`listen`、`api`、`web`、`permissions` 的 `edit` / `clear` |

读写混用的命令按动作细分，命令组按子命令细分，名字写作 `命令.动作`（如 `group.add`、`scheduled.cancel`、`auth.qr`、`task.attach`）；`larkx-cli permissions` 列出全部名字与归属。

规则是允许和拒绝两个名字列表（逗号分隔或 JSON 数组），名字可以是 `*`、分组、命令或 `命令.动作`。判定时从具体到宽泛逐级找（`命令.动作` → 命令 → 分组 → `*`），第一级命中的规则生效，同一级上拒绝优先；都没命中则允许。

```bash
# 只读，再加发文本消息；其余一律拒绝
LARKX_DENY='*'
LARKX_ALLOW=local,query,send

# 只禁群管理和撤回
LARKX_DENY=manage,recall

# 禁群管理，但允许改群名（更具体的规则优先）
LARKX_DENY=manage
LARKX_ALLOW=group.rename
```

- **跟随账号**：`larkx-cli permissions edit` 在终端里打开分组树，给当前登录的账号设置规则：方向键移动、左右折叠展开，每一项在继承 / 允许 / 拒绝之间切换（空格轮换，或 `a` / `d` / `i`），每行实时显示最终能否执行、由哪条规则决定，`s` 保存、`q` 退出（有未保存的修改时先确认）。规则存在凭证旁边（即数据目录）的 `permissions.json`（以 user_id 为键），这个账号登录时整体替代上面的全局规则；账号还没有自己的规则时，编辑从全局规则的副本开始。`larkx-cli permissions clear` 清除，回到全局规则。脚本里改规则就直接写环境变量或 `permissions.json`。
- **被拒绝时**：退出码 126，stderr 说明是哪条规则拒绝的；`-h` 不受限制。规则里有不认识的名字、或 `permissions.json` 损坏时，所有命令都报错退出（退出码 1），不会放行。
- **只改自己创建的文档**：`LARKX_OWN_DOCS_ONLY=true` 时，在上面规则之外再加一道：指定一篇文档的编辑命令（`doc rename` / `append` / `attach` / `write` / `replace` / `slide-cp` / `slide-rm` / `revert` / `resolve` / `comment-rm` / `set-link`）先核对文档的创建者（不是所有者：所有权可以转让，创建者不变），不是当前账号就以 126 拒绝；没法逐篇核对的 `doc rm` / `mv` / `whiteboard-add` / `whiteboard-text` / `whiteboard-move` / `whiteboard-rm` 和 `upload --replace` 一律拒绝。新建（`doc create` / `import` / `cp` / `upload`）不受影响。适合让 agent 以本人身份写文档又不碰别人的文档，例如 `LARKX_DENY='*'`、`LARKX_ALLOW=local,query,doc.import,doc.write,doc.append,doc.replace`、`LARKX_OWN_DOCS_ONLY=true`。
- 规则拒绝了 `system` 时 `larkx-cli permissions edit` / `clear` 也会被拒，要改回请直接编辑 `permissions.json` 或环境变量。
- 这是防误操作的护栏，不是安全边界：agent 以 `--dangerously-skip-permissions` 运行，能改环境变量或数据目录就能绕过。

## 给 AI agent 用的 skill

[`skills/larkx-cli`](skills/larkx-cli/SKILL.md) 是一份 [Agent Skill](https://agentskills.io)，告诉 Claude Code、Codex 等 agent 什么时候用 `larkx-cli`、它和官方 `lark-cli` 的区别、怎么调用、哪些命令要先经你确认。用 [`skills`](https://github.com/vercel-labs/skills) 安装器装到当前项目（加 `-g` 则对所有项目生效）：

```bash
npx skills add fnfun/lark-agent-x-ts
```

也可以把 `skills/larkx-cli` 目录复制到 agent 的 skill 目录（Claude Code 是 `.claude/skills/`，Codex 是 `.agents/skills/`）。skill 只有说明文字：`larkx-cli` 本身仍要先放进 PATH 并登录，见上文。

## 作为库使用

库入口在 Node（≥ 22.19）与 Bun 下都能用，导出登录凭证、网关客户端、消息长连接与资源下载；消息库（`Bun.SQL`）与本地 agent（`Bun.spawn`）依赖 Bun，只在命令行里用。作为 git 依赖安装时，Node 加载 `prepare` 编译出的 `lib/`，Bun 直接加载 `src/`（TypeScript 项目在 tsconfig 里设 `customConditions: ["bun"]` 即可直接用源码做类型检查，不依赖 `lib/`）。把本库打进自己的 Bun 单文件可执行时，在入口处 `import 'lark-agent-x-ts/bun-assets'`，协议资产随之嵌入。

```ts
import { LarkAuth, LarkClient, PermissionDenied, setLogSink } from 'lark-agent-x-ts';

setLogSink((level, module, msg) => myLogger.log(level, `${module} - ${msg}`)); // 可选：接到宿主日志，默认写 stderr
const client = await LarkClient.create(new LarkAuth('/path/to/credentials.json')); // 默认读本次生效账号的凭证（见多账号）；联网校验
await client.sendMsg('你好', '<chat_id>');
await client.sendMessage('<chat_id>', { markdown: '## 结论\n- 周五上线' }); // Markdown 富文本
await client.sendMessage('<chat_id>', { image: readFileSync('shot.png'), name: 'shot.png' }); // 图片/文件自动上传；file: 字节 + name 发文件
await client.api('chats.PullChatsByIdsRequest', { chatIds: ['<chat_id>'] });
await client.connectWebsocket(async (msg) => console.log(msg.chat_id, msg.from_id, msg.content), undefined, undefined, async (ev) => console.log(ev.message_id, ev.reaction_type)); // 第 4 个参数收表情变化
const groupId = await client.createGroup('项目协作群', ['<user_id>']); // 另有 addMembers、removeMembers、updateGroup
await client.scheduleMessage('<chat_id>', { text: '周会提醒' }, Date.now() + 3_600_000); // 定时发送；scheduledMessages / rescheduleMessage / cancelScheduledMessage
const [en] = await client.translateText(['周五上线'], 'en'); // translateMessages(ids, 'zh') 翻译消息
await client.forwardMessage('<msg_id>', ['<chat_id>']); // 转发，返回会话 → 新消息 id
await client.readStates('<chat_id>', ['<msg_id>']); // 谁读了、谁没读；myReadStates 看自己是否读过
await client.addReaction('<msg_id>', 'DONE'); // 另有 editMessage、recallMessage、removeReaction、reactions
const names = await client.userNames(['<user_id>']); // id → 名字（批量、缓存）；chatMembers(chatId) 列群成员
const today = await client.historyRange('<chat_id>', { since: Date.now() - 3_600_000 }); // 按时间范围拉会话历史
const mentions = await client.unreadMentions(); // 未读的 @我；unreadChats() / unreadMessages(chatId)
const hits = await client.searchMessages('月报', { since: Date.now() - 7 * 86_400_000, atIds: [client.auth.userId] }); // 跨会话搜消息；另有 attachmentTypes、chatType、senderTypes
const people = await client.searchUsers('同事', { chatted: true }); // 另有 searchBots、searchChats、userProfile(userId)、chatList()、chatInfo(chatId)
const dm = await client.directChat('<user_id>'); // 与某人的私聊（没有时自动创建）；findDirectChat 只查已有的（没有时为 null，服务端没说清有没有时抛错）
const tasks = new Tasks(client); // import { Tasks } from 'lark-agent-x-ts'；list、listTasks、search、get、create、update、attach、detach、complete、reopen、delete、comment、comments、subtasks、lists、searchLists、createList、deleteList、addToList、removeFromList、sections、addSection、renameSection、deleteSection
const t = await tasks.create({ title: '周报', due: Date.now() + 86_400_000, assigneeIds: ['<user_id>'] });
const cal = new Calendar(client); // events({ since, until })、get、search(query, { since, until })、busy(userIds, since, until)、create({ summary, start, end })、update、delete、calendars
await client.command(1002001, 'calendarweb.ListCalendarEventsRequest', { params: [] }, 'calendarweb.ListCalendarEventsResponse'); // cmd 映射里没有的网关命令
await client.sendMessage('<chat_id>', { markdown: '图 ![a](img_v3_xxx)', attachments: [{ data: readFileSync('a.pdf'), name: 'a.pdf' }] }); // 另有 { video, name, cover? } 与 { audio }（Ogg/Opus）
await client.setMuted(['<chat_id>'], true); // 另有 setGroupNickname、chatAdmins / updateAdmins、setPostPermission、joinRequests / handleJoinRequest、chatShareLink、forwardThread、createFeedGroup / renameFeedGroup / deleteFeedGroup / addToFeedGroup / removeFromFeedGroup
const [quoted] = await client.getMessages(['<msg_id>']); // 按 id 取消息；threadMessages(rootId) 取整个话题
const links = anchorLinks(quoted.content_data); // 富文本锚点里的链接（贴进来的链接只在这里，content 里没有）
const missed = await client.missedMessages(Date.now() - 10 * 60_000); // 断线重连后补收：某时刻之后到达的消息（含话题回复）

// 权限：默认不检查（全部允许）。permissions: true 按与命令行相同的规则，也可以直接给一份规则
const guarded = await LarkClient.create(new LarkAuth(), { permissions: { allow: ['query', 'send'], deny: ['*'] } });
await guarded.recallMessage('<msg_id>').catch((e) => e instanceof PermissionDenied && e.permission); // 'recall'
```

**权限**：`LarkClient.create` 的 `permissions` 选项开启与命令行同一套[命令权限](#命令权限)，不传时不检查，与以前一致。

- `true`：用凭证旁 `permissions.json` 里这个账号的规则，没有则用 `LARKX_ALLOW` / `LARKX_DENY`；每次调用时重新读取，改了规则不用重启。也可以直接传 `{ allow, deny }`。
- 每个公开方法归到一个同名的权限项上（按最接近的命令归类，如 `addMembers` → `group.add`、`sendMessage` 按内容归到 `send` / `send-image` / `send-file` / `send-video` / `send-audio`、`api` 与 `gatewayPost` → `api`），不允许时抛 `PermissionDenied`（带 `permission`、`group`、`rule`）。
- 只检查调用方直接调的那一层：方法内部再调其他方法（如发送时内部调网关）不再检查；传给方法的回调（如长连接的 `onMessage`）不算在内，回调里的调用照常检查。
- 独立函数 `uploadImage`、`uploadFile`、`downloadMessageResource`、`listFolder`、`unpackArchive`（客户端的 `listFolder(msgId)` 用的就是它们）、`parseCsv` / `toCsv`（RFC 4180，配合 `Sheets.read` 的行）、`unifiedDiff` / `diffLines`，以及 `WebSession`（网页应用接口：`new WebSession(auth).json('GET', '/space/api/user/')`）和基于它的 `Docs`、`DocComments`、`DocPermissions`、`DocEditor`、`DocHistory`、`MindnoteEditor`、`SlidesEditor`、`WhiteboardEditor`、`Wiki`、`Base`、`Sheets`（`new Docs(new WebSession(auth))`）不经过客户端，不受权限控制。
- `DocEditor.overwrite` 只在写完新正文的那次提交里删旧正文。开始写入之后失败时会读回文档，抛出 `OverwriteFailed`：`state` 为 `unchanged`（正文没变）、`partial`（部分写入，错误信息里写明新旧正文各有多少块）或 `unknown`（没能读回，或请求可能稍后才生效），`cause` 是原始错误。`larkx-cli doc write` 输出同样的信息。
- 基于客户端构造的领域对象（`new Tasks(client)`、`new Calendar(client)`）沿用它的权限设置：每个方法按 `task.<动作>` / `cal.<动作>` 检查，内部发出的网关调用不再按 `api` 检查。
- `PERMISSIONS`、`GROUPS`、`decide`、`loadRules`、`saveAccountRules` 也一并导出，可用来做自己的权限界面。

## 开发

```bash
bun test                    # 单测 + 与 Python 版的对照测试
bun run test:node           # 编译库到 lib/，在 Node 下跑冒烟测试（协议资产、编解码、凭证读写）
bun run typecheck && bun run lint
LARKX_TEST_MYSQL_URL=mysql+pymysql://root:test@127.0.0.1:33306/larkx bun test   # 存储测试同时跑 MySQL
```

- **对照样本**：`tests/fixtures/parity.json` 由 `scripts/gen-parity-fixtures.py` 用 fork 版的 Python 实现生成（合成数据，不含真实消息），改了编解码逻辑时在装有 fork 版的 Python 环境里重新生成。
- **协议更新**：飞书改协议后按 [scripts/proto-pipeline/README.md](scripts/proto-pipeline/README.zh-CN.md) 重建 `assets/`。
- **语言**：代码注释用英文；日志、错误信息、测试描述、命令行输出仍用简体中文（输出要与 fork 版兼容）。文档中英双语：`X.md` 为英文，`X.zh-CN.md` 为中文，改其中一份时在同一个 commit 里同步另一份。

## 风险提示与免责声明

- 这是对飞书网页版内部协议的非官方实现，与字节跳动 / 飞书 / Lark 无任何关联。协议随时可能变化导致失效。
- `assets/` 下的全量网关定义与接口映射（`lark_all.binpb`、`core.binpb`、`cmd_map.json`）由管线从飞书网页客户端下发的脚本中自动提取生成，相关权利归字节跳动所有，收录仅为实现互通，不属于本仓库或原作者的作品。
- 以个人账号经非官方客户端收发消息存在账号风控风险，请只在自己的账号上、以自己能承担后果的方式使用；不要用于批量发送或骚扰他人。使用时请遵守飞书 / Lark 的服务条款与所在地法律法规。
- 本项目按现状提供，不作任何明示或默示的担保；因使用本项目造成的账号封禁、数据丢失或其他损失，由使用者自行承担。
- 凭证（cookie）等同于账号登录态，只保存在本机数据目录，请勿提交或分享。
- 权利人如认为本仓库的内容侵犯其权益，请提 issue 联系，本仓库会随即处理或下线。

## 来源与致谢

- 本项目是 [cv-cat/LarkAgentX](https://github.com/cv-cat/LarkAgentX)（作者 CVCat）的 TypeScript 重写：协议逆向、消息编解码、登录流程与 protobuf 定义来自原项目，功能与思路的原创归原作者所有。
- 重写基线是 fork [Thxzzzzz/LarkAgentX](https://github.com/Thxzzzzz/LarkAgentX) 的 `feat/message-link` 分支，commit [`3e406cd`](https://github.com/Thxzzzzz/LarkAgentX/commit/3e406cd57aed7c94b058b25676522a07b2eb9818)（2026-10-13）。命令行用法、数据目录、`credentials.json` 与 `messages.db` 格式与它一致，可直接替换 `larkx-cli` 命令，Python 版写下的凭证和消息库原样沿用；逐模块对照与有意差异见 [docs/compat.md](docs/compat.zh-CN.md)。
- 原项目未附带开源许可证，版权归原作者。本仓库公开源码仅供学习与交流，**不附带许可证、不发布到 npm**；原作者如有异议，本仓库会随即下线。

感谢 [CVCat](https://github.com/cv-cat) 的 [LarkAgentX](https://github.com/cv-cat/LarkAgentX) 完成了协议逆向这项最难的工作。
