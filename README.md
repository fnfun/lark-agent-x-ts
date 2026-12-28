# lark-agent-x-ts

English | [简体中文](README.zh-CN.md)

A TypeScript implementation of a messaging channel over the Feishu / Lark web client's internal protocol: log in to a personal account by QR code, receive all messages over a long-lived connection and save them to a local database, send messages as yourself, mark messages as read, generate message links, call any gateway API, and optionally hook up a local Claude Code as a "digital twin" that replies automatically. Bundled with Bun into a **single-file executable**; the library entry point can be embedded in a Node process.

## Installation and build

Requires [Bun](https://bun.sh) ≥ 1.3.

```bash
bun install
bun run build                 # → dist/larkx-cli (single-file executable for the current platform, about 64MB)
bun run build:all             # → dist/larkx-cli-bun-<platform>: macOS arm64/x64, Linux arm64/x64, Windows x64
bun src/cli/main.ts <command> # or run straight from source
```

The x64 targets use Bun's `baseline` build (no AVX2 required, so it also runs on older CPUs and under translation layers). For why Bun was chosen, see [docs/adr/0001-bun-single-binary.md](docs/adr/0001-bun-single-binary.md).

Put `dist/larkx-cli` on your PATH and you're done. `larkx-cli --version` prints the version and the build commit.

## Commands

| Command | Description |
|-------|------|
| `larkx-cli auth qr` | Log in by QR code (recommended; `--region lark` logs in to Lark, the international version) |
| `larkx-cli auth import` | Log in by pasting a cookie |
| `larkx-cli auth check` / `status` | Check whether the credentials have expired / show a credentials overview |
| `larkx-cli account list` / `current` / `use <name>` / `rm <name> --yes` | Accounts on this machine (`*` marks the one in effect; `--json`) / print the account in effect / switch the account later commands use / delete an account's data directory; see [Multiple accounts](#multiple-accounts) |
| `larkx-cli send <chat_id> <text>` | Send a message (`--root` replies into a thread, `--reply <msg_id>` sends a quote reply, `--links` sends `[text](url)` as hyperlinks, `--md [--title]` sends Markdown (rendered as Markdown by the client; `![alt](src)` images given as an image key, an http(s) URL or a path relative to the current directory are uploaded and shown inline; `--attach <path,...>` puts files in the message's attachment zone), `--post [--title]` sends HTML rich text, `--rich <json\|@file>` sends structured rich text; `--cid` sets the idempotency key, so resending with the same cid never sends a duplicate). Wherever a command takes `<chat_id>` to send to or read from (`send`, `send-image`, `send-file`, `schedule`, `history`), `user:<user_id>` means the direct chat with that user: sending creates it if there is none yet, `history` only reads an existing one and fails otherwise |
| `larkx-cli send-image <chat_id> <path>` / `send-file` / `send-video` / `send-audio` | Send an image / file / MP4 video (`--cover <image>`) / voice message (Ogg/Opus, the format the client records); local files are uploaded automatically and durations are read from the file; `--root` and `--reply` are supported too |
| `larkx-cli schedule <chat_id> <text> --at <time>` / `larkx-cli scheduled <chat_id>` | Schedule a message (`--at 10m`, `--at "2026-10-15 09:30"`, `--md`; each chat can have only one pending scheduled message at a time) / list pending scheduled messages (`--cancel`, `--reschedule` together with `--at`) |
| `larkx-cli translate <text>` | Translate text (`--to en`, default zh); with `--msg` the arguments are message ids and those messages are translated |
| `larkx-cli forward <msg_id> <chat_id...>` | Forward a message to one or more chats (`--thread`: `msg_id` is a thread's root message and the whole thread is forwarded) |
| `larkx-cli group info <chat_id>` / `create <name>` / `add` / `remove` / `rename` | Show group details (owner, member count, description, my role, who may post, `--json`), create a group chat (`--members`, `--desc`, `--topic` creates a topic group), add members, remove members, rename the group or change its description; `nickname <chat_id> [name]` sets or clears my nickname in the group, `admins` / `admin <chat_id> <user_id...>` (`--remove <ids>`) list and change admins, `moderation <chat_id> anyone\|admins\|whitelist` (`--add` / `--remove`) sets who may post, `requests <chat_id>` lists join requests (`--approve` / `--reject <ids>`), `link <chat_id>` (`--days`, `--forever`) gets a share link to join |
| `larkx-cli pin <chat_id> <msg_id>` / `larkx-cli pins <chat_id>` | Pin a message (`--remove` unpins) / list pinned messages in a chat |
| `larkx-cli shortcut [chat_id,...]` | Pin chats to the top of the chat list (`--remove` unpins; with no arguments, lists pinned chats) |
| `larkx-cli tags [tag]` | Feed tags (feed groups): list tags, or list the chats under a tag; `--create <name>`, `--rename <name>`, `--delete`, `--add` / `--remove <chat_id,...>` manage tags (only affects me) |
| `larkx-cli mute <chat_id...>` | Mute chats (do not disturb; only affects me); `--remove` turns notifications back on, `--at-all` also mutes / unmutes @all |
| `larkx-cli flag <msg_id...>` / `larkx-cli flags` | Flag messages (`--chat` flags chats, `--remove` unflags) / list my flags |
| `larkx-cli recall <msg_id...>` / `larkx-cli edit <msg_id> <text>` | Recall messages / edit a text or rich-text message you sent (`--links`, `--rich`) |
| `larkx-cli react <msg_id> <emoji>` / `larkx-cli reactions <msg_id...>` | Add a reaction (e.g. `THUMBSUP`, `DONE`; `--remove` removes it) / show the reactions on messages |
| `larkx-cli read-status <chat_id> <msg_id...>` | Read status of messages: read/unread counts and the list of who hasn't read (sender's view, `--names`); `--me` shows whether I have read them |
| `larkx-cli read <chat_id> <msg_id...>` | Mark messages as read (same as viewing them in the client; thread replies are marked per thread) |
| `larkx-cli message-link <chat_id> <msg_id...>` | Generate official message links (one message links to that message; several produce a combined link) |
| `larkx-cli self-chat` | Print the chat_id of your self chat (fails when there is none yet or the lookup fails; sending yourself a first message with `larkx-cli send user:<your user_id> <text>` creates it) |
| `larkx-cli listen` | Long-running: receive messages over the long-lived connection and save them to the local database; after reconnecting, automatically backfills messages missed while disconnected (including thread replies); updates the local database when the other side recalls or edits a message; logs reaction changes |
| `larkx-cli listen --agent` (or `bun run agent`) | Long-running: receive messages and hand them to a local coding agent for automatic replies; Feishu / Lark document links in a message are read with your access and put into the prompt (at most 3, each cut to 8,000 characters) |
| `larkx-cli messages <chat_id>` | Read message records from the local database (`--anchor` shows only a thread; an empty string shows only the main chat) |
| `larkx-cli history <chat_id>` | Fetch message history (`--save` saves to the local database; `--since` / `--until` fetch the latest `--count` messages in a time range, e.g. `--since 2h`, `--since 2026-10-01`; `--order desc` lists newest first, `--reactions` adds each message's reactions) |
| `larkx-cli get <msg_id...>` | Fetch messages by id (across chats; also takes message links, `applink…/client/message/link/open?token=…`; `--save` saves to the local database, `--json`) |
| `larkx-cli thread <root_id>` | Fetch a thread: the root message plus the latest replies (also takes the message link of a shared thread or of a message in it; `--count`, `--save`, `--json`) |
| `larkx-cli download <msg_id> -o <path>` | Download the image/file in a message (fetched from the server if the message isn't in the local database); for a rich-text message `-o` is a directory and every embedded image goes there |
| `larkx-cli folder <msg_id>` | List the files in a folder message, or in an archive file message (zip etc., unpacked by the server); `--path a/b` lists a subfolder, `-r` everything below, `--json`; a file inside downloads with `larkx-cli download <msg_id> --key <key> --chat <chat_id>` |
| `larkx-cli api <type_name> '<json>'` | Call any gateway API (type names are listed in `assets/cmd_map.json`) |
| `larkx-cli task <action>` | Tasks: `list` (`--done`, `--all`; `--list <guid>` lists a task list's tasks in its order, with their sections), `search <keyword>`, `get <guid...>` (description, due, reminder, assignees, followers, lists, parent, attachments), `subtasks <guid>`, `create <title>` (`--desc`, `--due`, `--all-day`, `--assignees`, `--followers`, `--parent`, `--list`, `--remind <minutes before due>`), `update <guid>` (`--title`, `--desc`, `--due` / `--remind` (`none` clears them), `--assignees` / `--followers` replace the list), `attach <guid> <path...>` / `detach <guid> <token...>` (attachments download with `larkx-cli doc download <token>`), `complete <guid...>` (`--reopen`), `delete <guid...>`, `comment <guid> <text>`, `comments <guid>`, task lists `lists` / `list-search <keyword>` / `list-create <name>` / `list-delete <guid>`, `list-add <list> <guid...>` (`--section`; moves tasks already in the list) / `list-remove <list> <guid...>`, sections `sections <list>` / `section-add <list> <name>` / `section-rename <list> <section> <name>` / `section-rm <list> <section>` (its tasks go back to the default section); `--json` where it lists. `larkx-cli task -h` lists them all |
| `larkx-cli doc <action>` | Docs and Drive: `search <keyword>`, `ls [folder]` (My Space or a folder; the first column is the node token), `create <name>` (`--type docx\|doc\|sheet\|base\|mindnote\|folder`, `--folder`), `import <path>` (Markdown / text / Word → docx, Excel / CSV → sheet, FreeMind `.mm` → mindnote, PowerPoint `.pptx` → slides; `--name`, `--folder`), `rm <token...>` (to the trash), `fetch <url\|obj_token>` (a docx as Markdown: headings, lists, to-dos, quotes, code, tables, inline styles and links, @mentions of people as `@name` and of documents as links; a mindnote as an outline, slides as their text by page), `append <doc> [markdown]` / `write <doc> [markdown]` (add Markdown at the end, or replace the body below the title; `write` takes only docx, `append` docx or a mindnote, and other types are refused before anything is written; tables and images on a line of their own, `![caption](path or URL)`, included; `--file` or stdin, put `--` before text starting with `-`; `append` to a mindnote adds a Markdown outline as topics, `--under <topic>` puts them below that topic, struck-through or checked items are done), `whiteboard <token>` (the nodes on a whiteboard: id, text, position and size; `fetch` shows a docx's whiteboards as `[画板](token)`; `--json`), `whiteboard-image <token>` (the server's preview image of a board; `-o`), `whiteboard-add <token> <text>` (a rectangle with text; `--x` / `--y` / `--width` / `--height`) / `whiteboard-text <token> <node_id> <text>` / `whiteboard-move <token> <node_id>` / `whiteboard-rm <token> <node_id...>`, `attach <doc> <path...>` (local files as attachments at the end; `fetch` shows them as `[name](file token)`, which `download` takes), `replace <doc> <find> <replacement>` (keeps the formatting; in a slides deck too, `--page` limits it to one page), `slide-cp <deck> <page>` (copies a page with its notes, `--at` places it, at the end by default) / `slide-rm <deck> <page...>`, `history <doc>` (a docx's history records, newest first: version, time, kind, editors; `--limit`; recent edits show up some minutes later), `history-fetch <doc> <version>` (the docx as of that record, as Markdown), `revert <doc> <version>` (restores that record; the restore is recorded too and can be undone the same way), `rename <doc> <name>`, `mv <token...> [--to folder]`, `cp <doc>` (`--name`, `--folder`), `trash` / `restore <token...>`, `upload <path>` (any size; `--replace <file>` uploads it as a new version of that file, which is how Markdown files are edited) / `download <file>` (`-o`) / `cat <file>` (a text or Markdown file to stdout), `diff <file> <local>` (it against a local draft, as `diff -u`; exit code 1 when they differ), `export <doc>` (docx → docx / pdf / md, sheet → xlsx; `--format`, `-o`), `comments <doc>` / `comment <doc> <text>` (on the whole document; `--quote <text>` comments on the first occurrence of that text in a docx) / `reply <doc> <comment_id> <text>` / `resolve <doc> <comment_id>` (`--reopen`) / `comment-rm`, `sharing <doc>` (link scope and collaborators) / `set-link <doc> closed\|tenant-view\|tenant-edit\|anyone-view\|anyone-edit`. `<doc>` is a link (wiki links included), or an obj_token with `--type` (docx by default); `--json` where it lists |
| `larkx-cli base <action>` | Base: `tables <base>`, `fields <base>`, `views <base>`, `records <base>` (`--limit`, `--view <id>`, `--where 'field=value;...'`, `--search <text>` for the text in any field, case-insensitive; both filter the whole table locally before the limit), `add <base> <field=value...>`, `set <base> <record_id> <field=value...>` (an empty value clears the cell), `rm <base> <record_id...>`, `field-add <base> <name>` (`--type text\|number\|select\|multiselect\|date\|checkbox\|person\|url\|link\|attachment\|formula\|lookup`, `--link-table` for a link to another table; person cells take user ids and link cells record ids, comma-separated; a formula takes `--formula '[Price]*[Qty]'`, fields of the table written as `[name]`; a lookup takes `--from <table> --take <field> --match 'their field=our field;...'` (`!=` for not equal, all to be met) and `--rollup values\|sum\|count\|average\|max\|min\|unique\|unique-count`; the server works formula and lookup values out and `records` reads the results), `attach <base> <record_id> <field> <path...>` (uploads files into an attachment field, after the ones it has; attachments read as file names), `field-rm <base> <field>` (by id or name; not the primary field), `view-add <base> <name>` (`--type grid\|kanban\|form\|gallery\|calendar\|gantt`; a kanban groups by a single select field, `--group`; calendars and gantts use date fields, `--start` / `--end`) / `view-rm <base> <view>` (by id or name; one view stays), `view-sort` / `view-group <base> [field[:desc]...]` and `view-filter <base> [condition...]` (`field=value`, `!=`, `~` contains, `!~`, `>`, `<`; an empty value after `=` / `!=` is empty / not empty; `--or`; none clears; `--view`, the current view by default; the web app applies them, `records --view` keeps the server's order), `table-add <base> <name>` (a primary text field, `--primary` names it, and a grid view) / `table-rm <base> <table_id>` (to the Base's trash; one table stays). Select cells take option names (missing ones are created), multi select comma-separated, dates `2026-11-20` or `2026-11-20 18:30`. `<base>` is a link (its `?table=` is used), a wiki link or a token; `--table` picks a table; `--json` where it lists |
| `larkx-cli sheet <action>` | Sheets: `tabs <sheet>`, `read <sheet>` (tab-separated rows, or `--csv`; `--range A1:C10`; a formula shows its stored result, or `=formula` when none is stored, as with formulas entered in the web app or by `write`, which the web app computes when the sheet is opened), `write <sheet> <A1=value...>` (numeric text becomes a number, an empty value clears, a value starting with `=` is a formula, e.g. `C1==SUM(A1:B1)`, which may refer to other tabs as `数据!A1` or `'数据'!A1`), `append <sheet> <row...>` (below the last non-empty row; cells split by `--sep`, `,` by default; or `--csv <file>` / `--csv -` for stdin), `replace <sheet> <find> <replacement>` (in a tab's cells, skipping formula cells; `--tab`), `style <sheet> <range>` (`--bold` / `--italic` / `--underline` / `--strike on\|off`, `--color` / `--background #rrggbb`, `--align left\|center\|right`, `--size`, `--format` a number format such as `0.00%`, `--border all\|outer\|none` with `--border-color`), `merge <sheet> <range>` (keeps the top-left value; `--undo` splits merged cells in the range), `tab-add <sheet> <name>` (`--at`, last by default) / `tab-rm <sheet> <name>` (one tab stays; `tabs` keeps listing a removed tab for about half a minute), `insert-rows` / `delete-rows <sheet> <row>` and `insert-cols` / `delete-cols <sheet> <column>` (rows from 1, columns as letters; `--count`, 1 by default; inserting goes before the given row or column). `<sheet>` is a link, a wiki link or a token; `--tab` picks a tab by name |
| `larkx-cli wiki <action>` | Wiki: `spaces` (the personal library first), `ls <space_id> [parent]` (top-level pages or a page's children), `get <node>`, `create <space_id> <title>` (`--parent`, `--type docx\|sheet\|base\|mindnote`), `rename <node> <title>`, `mv <node> <parent>` (with its subtree, across spaces too), `cp <node>` (`--parent`, `--title`), `rm <node>` (with its subtree, to the space's trash). `<node>` is a wiki link or wiki_token; read a page with `doc fetch <wiki link>` |
| `larkx-cli minutes fetch <minutes link>` | Minutes: the whole recognized transcript, each paragraph with its time offset and speaker (`--json`); says so when the owner has not allowed exporting |
| `larkx-cli cal <action>` | Calendar: `calendars`, `agenda` (today by default; `--days`, `--since` / `--until`, `--calendar`; each occurrence of a recurring event is listed, marked `(重复)`), `get <key>` (with the description), `search <keyword>` (title, description, location, attendees; `--since` / `--until`), `busy <user_id...> --start <time>` (`--end`, default one hour; whether each person has anything in that range, free/busy only), `create <title> --start <time>` (`--end`, default one hour; `--desc`, `--location`, `--all-day`, `--rrule FREQ=WEEKLY;COUNT=4`; no attendees, nobody is notified), `update <key>` (`--title`, `--start`, `--end`, `--desc`, `--location`), `delete <key...>` (a recurring event as a whole; `--at <occurrence start>` with `--scope this\|future\|all` deletes that occurrence, or it and the ones after); `--json` where it lists |
| `larkx-cli web <METHOD> <path> ['<json>']` | Call a web app's API on the tenant domain with the login cookies (e.g. `larkx-cli web GET /space/api/user/`; `--query '<json>'`); the app's entry page is opened first so its cookies are set. Which apps work is listed at the top of `src/web.ts` |
| `larkx-cli chats` / `larkx-cli sessions` | Chat list / agent session table |
| `larkx-cli search <keyword>` | Search users/group chats |
| `larkx-cli search-messages [keyword]` | Search messages across chats (`--chat`, `--from`, `--since`/`--until`: `3d`, `2026-10-01` or a timestamp; `--at-me` (also matches @all), `--at <user_id,...>`, `--attachment image,video,file,link,folder`, `--chat-type group\|p2p`, `--sender-type` / `--exclude-sender-type user\|bot`; `--limit`, `--json`). The keyword may be left out when a filter is given |
| `larkx-cli unread` | Chats with unread messages; `--chat <id>` shows a chat's unread messages, `--at` shows only unread messages that @mention me in each chat (`--since`, `--names`, `--json`) |
| `larkx-cli user <user_id>` | A person's profile card: name plus the visible fields such as department, email and status (`--json`; which fields appear depends on the tenant and what you may see) |
| `larkx-cli search-users [keyword]` / `larkx-cli search-bots [keyword]` | Search people (`--chatted`, `--exclude-external`, `--resigned`, `--enterprise-email`, `--ids`) / bots and AI agents (`--chat`, `--chatted`); `--limit`, `--json` |
| `larkx-cli chat-search [keyword]` / `larkx-cli chat-list` | Search group chats by name or members (`--member <user_id,...>`, `--mode group\|topic`, `--sort active\|created\|members`) / list chats from the server, most recently active first (`--type p2p\|group\|topic`, `--exclude-muted`; direct chats show the other person's name); `--limit`, `--json` |
| `larkx-cli members <chat_id>` / `larkx-cli users <user_id...>` | Chat members (id, name, user/bot) / look up user names in bulk; with `--names`, `history`, `get` and `thread` show senders by name |
| `larkx-cli config` | Show the effective configuration |
| `larkx-cli permissions` | Which permission group each command belongs to and whether it can run now (`--json`); `edit` edits the current account's rules interactively in the terminal, `clear` clears them; see [Command permissions](#command-permissions) |

## Configuration

Everything has a default; override with environment variables or a `.env` in the current directory (loaded automatically by Bun at startup):

```bash
LARKX_REGION=feishu          # feishu (Feishu, China) | lark (Lark, international); only affects the first login when there are no credentials yet
LARKX_HOME=~/.larkx          # data directory: credentials.json, messages.db, permissions.json, login_qr.png (of the default account; other accounts live in accounts/<name>/)
LARKX_ACCOUNT=              # account to run as; empty = the one chosen with `larkx-cli account use`, else the default account
LARKX_STORAGE_URL=           # empty = SQLite (LARKX_HOME/messages.db); for MySQL use mysql+pymysql://<user>:<password>@<host>:3306/<db>
LARKX_CONTEXT_SCOPE=anchor   # agent context boundary: anchor (chat + thread) | chat (chat) | global (shared by all)
LARKX_AGENT_BACKEND=claude   # claude | none
LARKX_SYSTEM_PROMPT=         # digital twin system prompt; empty uses the built-in default
LARKX_MARK_READ=true         # automatically mark received messages as read; when false, the caller runs `larkx-cli read` when needed
LARKX_AGENT_REACTIONS=false  # hand reactions others add to/remove from my messages to the digital twin (e.g. treat a thumbs-up as approval to proceed)
LARKX_DENY=                  # commands and groups denied; LARKX_ALLOW lists the allowed ones; see Command permissions below
LARKX_OWN_DOCS_ONLY=false    # true limits document edits to documents I created; see Command permissions below
LARKX_TRIGGER_PREFIX=        # only hand messages starting with this prefix to the agent; there are also LARKX_TRIGGER_CHAT_TYPES / _INCLUDE_CHATS / _EXCLUDE_CHATS / _INCLUDE_SENDERS / _INCLUDE_TAGS (feed tag names or ids) / _KEYWORDS / _GROUP_AT_ONLY
```

Credentials don't go in `.env`; manage them with `larkx-cli auth qr` / `larkx-cli auth import`.

### Multiple accounts

Each account has its own data directory (credentials, message database, permission rules, agent sessions). The default account is `LARKX_HOME` itself, exactly as with a single account; every other account is `LARKX_HOME/accounts/<name>/`. Names may use letters, digits, `_`, `.` and `-`, and `default` means the default account.

```bash
larkx-cli --account work auth qr --region lark   # log a new account in (the directory is created on login)
larkx-cli --account work chat-list               # run one command as that account
larkx-cli account use work                       # later commands use it by default
larkx-cli account list                           # all accounts; * marks the one in effect
larkx-cli account use default                    # back to the default account
```

- The account in effect is `--account` (before the command name) > `LARKX_ACCOUNT` > the one chosen with `larkx-cli account use` (remembered in `LARKX_HOME/current-account`) > the default account. A run keeps its account to the end, and so do the processes it starts: the agent behind `larkx-cli listen` calls `larkx-cli` as the same account even if `account use` switches meanwhile.
- An existing data directory can join as an account by linking it in: `ln -s ~/.larkx-feishu ~/.larkx/accounts/feishu`. `larkx-cli account rm` then removes only the link.
- With `LARKX_STORAGE_URL` set to MySQL, all accounts share that database; give each account its own `LARKX_STORAGE_URL` if their messages must stay apart.
- The library follows the same rule: `new LarkAuth()` without a path reads the credentials of the account in effect.

### Command permissions

Every command can be allowed or denied individually or by group, to limit what the digital twin can do (the agent started by `listen --agent` also calls `larkx-cli`, and shares the same rules with you). With no configuration, everything is allowed. The same rules can also be enabled when used as a library; see [Using as a library](#using-as-a-library).

| Group | Contains |
|---|---|
| `local` | Read-only local data: `auth status`, `account list` / `current`, `config`, `chats`, `sessions`, `messages`, `permissions` (view) |
| `query` | Read-only Feishu data: `auth check`, `history`, `get`, `thread`, `search`, `search-messages`, `search-users`, `search-bots`, `chat-search`, `chat-list`, `unread`, `members`, `users`, `user`, `group info` / `admins` / `requests` (listing), `task` listing and reading (`list`, `search`, `get`, `subtasks`, `comments`, `lists`, `list-search`, `sections`), `doc search` / `ls` / `fetch` / `cat` / `diff` / `whiteboard` / `whiteboard-image` / `history` / `history-fetch` / `trash` / `download` / `export` / `comments` / `sharing`, `wiki spaces` / `ls` / `get`, `base tables` / `fields` / `views` / `records`, `sheet tabs` / `read`, `minutes fetch`, `cal calendars` / `agenda` / `get` / `search` / `busy`, `reactions`, `read-status`, `pins`, `flags`, `tags` (listing), `translate`, `message-link`, `self-chat`, `download`, `folder`, plus listing with `scheduled` and `shortcut` |
| `outbound` | Sending new messages: `send`, `send-image`, `send-file`, `send-video`, `send-audio`, `schedule`, `forward`, `task create` / `comment` (assignees and followers are notified), `doc comment` / `reply`, plus cancelling and rescheduling with `scheduled` |
| `modify` | Changing existing messages or state that others can see: `recall`, `edit`, `react`, `pin`, `read`, `group nickname`, `task update` / `complete` / `attach` / `detach` / `list-add` / `list-remove` / `section-add` / `section-rename` / `section-rm`, `doc rename` / `resolve` / `append` / `attach` / `slide-cp` / `whiteboard-add` / `whiteboard-text` / `whiteboard-move` / `write` / `replace` / `revert`, `wiki rename`, `base add` / `set` / `attach` / `field-add` / `view-add` / `view-sort` / `view-group` / `view-filter` / `table-add`, `sheet write` / `append` / `replace` / `style` / `merge` / `insert-rows` / `insert-cols` / `tab-add` |
| `organize` | Organizing that only affects yourself: `flag`, `mute`, `task list-create`, `doc create` / `import` / `mv` / `cp` / `restore` / `upload`, `wiki create` / `mv` / `cp`, `cal create` / `update`, plus pinning and unpinning with `shortcut` and editing with `tags` |
| `manage` | Group chat management: `group`'s `create` / `add` / `remove` / `rename` / `admin` / `moderation` / `link`, and approving or rejecting with `requests`; who can open a document by link (`doc set-link`) |
| `destroy` | Deleting: `task delete`, `task list-delete` (gone for everyone involved), `doc rm` (to the trash), `doc comment-rm`, `doc slide-rm`, `doc whiteboard-rm`, `wiki rm`, `base rm` / `field-rm` / `view-rm` / `table-rm`, `sheet delete-rows` / `delete-cols` / `tab-rm`, `cal delete` |
| `system` | Account and process level: `auth`'s `qr` / `import`, `account use` / `rm`, `listen`, `api`, `web`, `permissions`'s `edit` / `clear` |

Commands that mix reads and writes are split by action, and command groups by subcommand, named `command.action` (e.g. `group.add`, `scheduled.cancel`, `auth.qr`, `task.attach`); `larkx-cli permissions` lists all names and the groups they belong to.

Rules are two name lists, allow and deny (comma-separated or a JSON array); a name can be `*`, a group, a command, or `command.action`. Matching goes from most specific to broadest (`command.action` → command → group → `*`); the first level with a matching rule decides, and at the same level deny wins; if nothing matches, the command is allowed.

```bash
# Read-only, plus sending text messages; everything else denied
LARKX_DENY='*'
LARKX_ALLOW=local,query,send

# Deny only group management and recall
LARKX_DENY=manage,recall

# Deny group management, but allow renaming groups (the more specific rule wins)
LARKX_DENY=manage
LARKX_ALLOW=group.rename
```

- **Per account**: `larkx-cli permissions edit` opens the group tree in the terminal and sets rules for the currently logged-in account: arrow keys move, left/right collapse and expand, and each item toggles between inherit / allow / deny (space cycles, or `a` / `d` / `i`); every line shows live whether it can finally run and which rule decides it; `s` saves, `q` quits (asking for confirmation first if there are unsaved changes). Rules are stored next to the credentials (i.e. in the data directory) in `permissions.json` (keyed by user_id), and when this account is logged in they replace the global rules above entirely; if the account has no rules of its own yet, editing starts from a copy of the global rules. `larkx-cli permissions clear` clears them and falls back to the global rules. To change rules from a script, write the environment variables or `permissions.json` directly.
- **When denied**: exit code 126, and stderr explains which rule denied it; `-h` is never restricted. If the rules contain an unknown name, or `permissions.json` is corrupt, every command exits with an error (exit code 1) rather than being let through.
- **Only documents I created**: with `LARKX_OWN_DOCS_ONLY=true`, on top of the rules, edit commands that name one document (`doc rename` / `append` / `attach` / `write` / `replace` / `slide-cp` / `slide-rm` / `revert` / `resolve` / `comment-rm` / `set-link`) first check the document's creator (not its owner: ownership can be transferred, the creator can't change) and are refused with 126 unless it is the current account; `doc rm` / `mv` / `whiteboard-add` / `whiteboard-text` / `whiteboard-move` / `whiteboard-rm` and `upload --replace`, which can't be checked one document at a time, are refused outright. Creating (`doc create` / `import` / `cp` / `upload`) is unaffected. Useful for letting an agent write documents as you without touching anyone else's, e.g. `LARKX_DENY='*'`, `LARKX_ALLOW=local,query,doc.import,doc.write,doc.append,doc.replace`, `LARKX_OWN_DOCS_ONLY=true`.
- If the rules deny `system`, `larkx-cli permissions edit` / `clear` are denied too; to change them back, edit `permissions.json` or the environment variables directly.
- This is a guardrail against mistakes, not a security boundary: the agent runs with `--dangerously-skip-permissions`, and anything that can change the environment variables or the data directory can get around it.

## Skill for AI agents

[`skills/larkx-cli`](skills/larkx-cli/SKILL.md) is an [Agent Skill](https://agentskills.io) that tells Claude Code, Codex and other agents when to use `larkx-cli`, how it differs from the official `lark-cli`, how to call it, and which commands need your confirmation first. Install it into the current project with the [`skills`](https://github.com/vercel-labs/skills) installer (add `-g` for all projects):

```bash
npx skills add fnfun/lark-agent-x-ts
```

Or copy the `skills/larkx-cli` directory into the agent's skill directory (`.claude/skills/` for Claude Code, `.agents/skills/` for Codex). The skill holds instructions only: `larkx-cli` itself has to be on your PATH and logged in, see above.

## Using as a library

The library entry point works under both Node (≥ 22.19) and Bun, and exports login credentials, the gateway client, the message long-lived connection, and resource download; the message database (`Bun.SQL`) and the local agent (`Bun.spawn`) depend on Bun and are only used in the CLI. When installed as a git dependency, Node loads the `lib/` compiled by `prepare`, and Bun loads `src/` directly (a TypeScript project can set `customConditions: ["bun"]` in its tsconfig to type-check directly against the source without depending on `lib/`). When bundling this library into your own Bun single-file executable, `import 'lark-agent-x-ts/bun-assets'` at your entry point, and the protocol assets are embedded along with it.

```ts
import { LarkAuth, LarkClient, PermissionDenied, setLogSink } from 'lark-agent-x-ts';

setLogSink((level, module, msg) => myLogger.log(level, `${module} - ${msg}`)); // optional: route to the host's logger; writes to stderr by default
const client = await LarkClient.create(new LarkAuth('/path/to/credentials.json')); // defaults to the credentials of the account in effect (see Multiple accounts); validates online
await client.sendMsg('你好', '<chat_id>');
await client.sendMessage('<chat_id>', { markdown: '## 结论\n- 周五上线' }); // Markdown rich text
await client.sendMessage('<chat_id>', { image: readFileSync('shot.png'), name: 'shot.png' }); // images/files are uploaded automatically; file: bytes + name sends a file
await client.api('chats.PullChatsByIdsRequest', { chatIds: ['<chat_id>'] });
await client.connectWebsocket(async (msg) => console.log(msg.chat_id, msg.from_id, msg.content), undefined, undefined, async (ev) => console.log(ev.message_id, ev.reaction_type)); // the 4th argument receives reaction changes
const groupId = await client.createGroup('项目协作群', ['<user_id>']); // also addMembers, removeMembers, updateGroup
await client.scheduleMessage('<chat_id>', { text: '周会提醒' }, Date.now() + 3_600_000); // scheduled send; scheduledMessages / rescheduleMessage / cancelScheduledMessage
const [en] = await client.translateText(['周五上线'], 'en'); // translateMessages(ids, 'zh') translates messages
await client.forwardMessage('<msg_id>', ['<chat_id>']); // forward; returns chat → new message id
await client.readStates('<chat_id>', ['<msg_id>']); // who has read it and who hasn't; myReadStates shows whether I have read it
await client.addReaction('<msg_id>', 'DONE'); // also editMessage, recallMessage, removeReaction, reactions
const names = await client.userNames(['<user_id>']); // id → name (batched, cached); chatMembers(chatId) lists group members
const today = await client.historyRange('<chat_id>', { since: Date.now() - 3_600_000 }); // fetch chat history by time range
const mentions = await client.unreadMentions(); // unread @mentions of me; unreadChats() / unreadMessages(chatId)
const hits = await client.searchMessages('月报', { since: Date.now() - 7 * 86_400_000, atIds: [client.auth.userId] }); // search messages across chats; also attachmentTypes, chatType, senderTypes
const people = await client.searchUsers('同事', { chatted: true }); // also searchBots, searchChats, userProfile(userId), chatList(), chatInfo(chatId)
const dm = await client.directChat('<user_id>'); // the direct chat with a user (created if missing); findDirectChat only looks for an existing one (null when there is none, throws when the server's answer leaves that open)
const tasks = new Tasks(client); // import { Tasks } from 'lark-agent-x-ts'; list, listTasks, search, get, create, update, attach, detach, complete, reopen, delete, comment, comments, subtasks, lists, searchLists, createList, deleteList, addToList, removeFromList, sections, addSection, renameSection, deleteSection
const t = await tasks.create({ title: '周报', due: Date.now() + 86_400_000, assigneeIds: ['<user_id>'] });
const cal = new Calendar(client); // events({ since, until }), get, search(query, { since, until }), busy(userIds, since, until), create({ summary, start, end }), update, delete, calendars
await client.command(1002001, 'calendarweb.ListCalendarEventsRequest', { params: [] }, 'calendarweb.ListCalendarEventsResponse'); // gateway commands missing from the cmd map
await client.sendMessage('<chat_id>', { markdown: '图 ![a](img_v3_xxx)', attachments: [{ data: readFileSync('a.pdf'), name: 'a.pdf' }] }); // also { video, name, cover? } and { audio } (Ogg/Opus)
await client.setMuted(['<chat_id>'], true); // also setGroupNickname, chatAdmins / updateAdmins, setPostPermission, joinRequests / handleJoinRequest, chatShareLink, forwardThread, createFeedGroup / renameFeedGroup / deleteFeedGroup / addToFeedGroup / removeFromFeedGroup
const [quoted] = await client.getMessages(['<msg_id>']); // fetch messages by id; threadMessages(rootId) fetches a whole thread
const links = anchorLinks(quoted.content_data); // links in rich-text anchors (a pasted link lives only there, not in content)
const missed = await client.missedMessages(Date.now() - 10 * 60_000); // backfill after reconnecting: messages that arrived after a given time (including thread replies)

// Permissions: not checked by default (everything allowed). permissions: true uses the same rules as the CLI, or pass a rule set directly
const guarded = await LarkClient.create(new LarkAuth(), { permissions: { allow: ['query', 'send'], deny: ['*'] } });
await guarded.recallMessage('<msg_id>').catch((e) => e instanceof PermissionDenied && e.permission); // 'recall'
```

**Permissions**: the `permissions` option of `LarkClient.create` enables the same [command permissions](#command-permissions) as the CLI; when it isn't passed, nothing is checked, same as before.

- `true`: uses this account's rules from `permissions.json` next to the credentials, or `LARKX_ALLOW` / `LARKX_DENY` if there are none; they are re-read on every call, so rule changes don't need a restart. You can also pass `{ allow, deny }` directly.
- Every public method maps to a permission item of the same name (classified under the closest command, e.g. `addMembers` → `group.add`, `sendMessage` → `send` / `send-image` / `send-file` / `send-video` / `send-audio` depending on the content, `api` and `gatewayPost` → `api`); when not allowed, it throws `PermissionDenied` (with `permission`, `group`, `rule`).
- Only the layer the caller calls directly is checked: other methods called internally by a method (e.g. the gateway call made while sending) aren't checked again; callbacks passed to a method (e.g. the long-lived connection's `onMessage`) don't count, and calls made inside a callback are checked as usual.
- The standalone functions `uploadImage`, `uploadFile`, `downloadMessageResource`, `listFolder` and `unpackArchive` (the client's `listFolder(msgId)` uses them), `parseCsv` / `toCsv` (RFC 4180, for `Sheets.read` rows), `unifiedDiff` / `diffLines`, and `WebSession` (web app APIs: `new WebSession(auth).json('GET', '/space/api/user/')`) with `Docs`, `DocComments`, `DocPermissions`, `DocEditor`, `DocHistory`, `MindnoteEditor`, `SlidesEditor`, `WhiteboardEditor`, `Wiki`, `Base` and `Sheets` built on it (`new Docs(new WebSession(auth))`), don't go through the client and aren't subject to permission control.
- `DocEditor.overwrite` removes the old body only in the commit that completes the new one. When it fails after writing started it reads the document back and throws `OverwriteFailed`: `state` is `unchanged`, `partial` (the message says how much of the old and new body the document holds) or `unknown` (it couldn't be read back, or the request may still take effect), and `cause` is the original error. `larkx-cli doc write` prints the same message.
- Domain clients built on a client (`new Tasks(client)`, `new Calendar(client)`) follow its permission setting: each method is checked as `task.<action>` / `cal.<action>`, and the gateway calls they make inside are not checked again as `api`.
- `PERMISSIONS`, `GROUPS`, `decide`, `loadRules`, and `saveAccountRules` are exported as well, so you can build your own permissions UI.

## Development

```bash
bun test                    # unit tests + parity tests against the Python version
bun run test:node           # compile the library to lib/ and run the smoke test under Node (protocol assets, encoding/decoding, credentials read/write)
bun run typecheck && bun run lint
LARKX_TEST_MYSQL_URL=mysql+pymysql://root:test@127.0.0.1:33306/larkx bun test   # also run the storage tests against MySQL
```

- **Parity fixtures**: `tests/fixtures/parity.json` is generated by `scripts/gen-parity-fixtures.py` using the fork's Python implementation (synthetic data, no real messages); when you change the encoding/decoding logic, regenerate it in a Python environment with the fork installed.
- **Protocol updates**: when Feishu changes the protocol, rebuild `assets/` by following [scripts/proto-pipeline/README.md](scripts/proto-pipeline/README.md).
- **Language**: code comments are in English; logs, error messages, test descriptions and CLI output stay in Simplified Chinese (the output must stay compatible with the fork). Docs are bilingual: `X.md` is English, `X.zh-CN.md` is Chinese, and a change to one goes into the other in the same commit.

## Risk notice and disclaimer

- This is an unofficial implementation of the Feishu web client's internal protocol and has no affiliation whatsoever with ByteDance / Feishu / Lark. The protocol may change at any time and stop it from working.
- The full gateway definitions and API mapping under `assets/` (`lark_all.binpb`, `core.binpb`, `cmd_map.json`) are extracted and generated automatically by the pipeline from scripts served by the Feishu web client. All related rights belong to ByteDance; they are included solely for interoperability and are not the work of this repository or of the original author.
- Sending and receiving messages with a personal account through an unofficial client carries the risk of triggering the platform's risk controls on the account. Use it only on your own account, and only in ways whose consequences you can bear; do not use it for bulk sending or to harass others. When using it, comply with the Feishu / Lark terms of service and the laws and regulations where you are.
- This project is provided as is, without any warranty, express or implied; any account suspension, data loss, or other loss caused by using this project is borne by the user.
- Credentials (cookies) are equivalent to the account's login session and are stored only in the local data directory; do not commit or share them.
- If a rights holder believes that content in this repository infringes their rights, please get in touch by opening an issue; this repository will promptly deal with it or be taken down.

## Sources and acknowledgements

- This project is a TypeScript rewrite of [cv-cat/LarkAgentX](https://github.com/cv-cat/LarkAgentX) (author: CVCat): the protocol reverse engineering, message encoding/decoding, login flow, and protobuf definitions come from the original project, and the original authorship of its features and ideas belongs to the original author.
- The rewrite is based on the `feat/message-link` branch of the fork [Thxzzzzz/LarkAgentX](https://github.com/Thxzzzzz/LarkAgentX), commit [`3e406cd`](https://github.com/Thxzzzzz/LarkAgentX/commit/3e406cd57aed7c94b058b25676522a07b2eb9818) (2026-10-13). CLI usage, the data directory, and the `credentials.json` and `messages.db` formats match it, so this can directly replace the `larkx-cli` command, and credentials and message databases written by the Python version keep working as is; for the module-by-module mapping and intentional differences, see [docs/compat.md](docs/compat.md).
- The original project comes with no open-source license, and its copyright belongs to the original author. This repository makes its source code public solely for learning and exchange; it **comes with no license and is not published to npm**. If the original author objects, this repository will promptly be taken down.

Thanks to [CVCat](https://github.com/cv-cat) for [LarkAgentX](https://github.com/cv-cat/LarkAgentX), which did the hardest part of the work: reverse engineering the protocol.
