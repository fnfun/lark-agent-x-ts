# Messages, chats, people and groups

## Contents

- [Ids](#ids)
- [Reads](#reads)
- [Writes: sending](#writes-sending)
- [Writes: existing messages and state](#writes-existing-messages-and-state)
- [Writes: groups](#writes-groups)
- [Receiving messages](#receiving-messages)
- [Raw interfaces](#raw-interfaces)

## Ids

Users, chats and messages have numeric ids. In `send`, `send-*`, `schedule` and `history`, a chat id can be
written `user:<user_id>`, meaning the direct chat with that person. Sending creates the chat if there is
none; `history` only reads one that exists. It exits 1 with `与 <user_id> 还没有会话…` when there is none, and
with `查找私聊失败: …` when the lookup failed (network, server error, unclear answer): that does not mean there
is no chat, so retry later or look in `chat-list --type p2p` (`peerId` is the other person's user id).
A thread is named by its root message's id (`anchor` in message JSON, when `scope` is `topic`).

## Reads

| Goal | Command |
|---|---|
| Find a group | `chat-search [keyword]` (`--member <user_id,...>`, `--mode group\|topic`, `--sort active\|created\|members`) |
| Find a person or bot | `search-users [keyword]` (`--chatted`, `--exclude-external`), `search-bots [keyword]` |
| Search people and groups at once | `search <keyword>` (always JSON) |
| Recent chats | `chat-list` (`--type p2p\|group\|topic`, `--exclude-muted`, `--limit`) |
| Unread | `unread` (chats), `unread --chat <chat_id>` (its messages, at most 50), `unread --at` (messages that @mention me or everyone); `--since`, default 30 days |
| Chat history | `history <chat_id>` (for `user:<user_id>`, see [Ids](#ids); `--count`, default 20; `--since`, `--until`, `--order asc\|desc`, `--reactions`) |
| Specific messages | `get <msg_id or message link...>` |
| A thread | `thread <root_id or message link>` (`--count`, default 50) |
| Search messages | `search-messages [keyword]` (`--chat`, `--from`, `--at-me`, `--at`, `--attachment image,video,file,link,folder`, `--chat-type group\|p2p`, `--sender-type user\|bot`, `--since`, `--until`, `--limit`, default 20); needs a keyword or a filter |
| Members, names, profile | `members <chat_id>`, `users <user_id...>`, `user <user_id>` |
| Group details | `group info <chat_id>`, `group admins <chat_id>`, `group requests <chat_id>` |
| Who has read it | `read-status <chat_id> <msg_id...>` (`--names`); `--me` for whether I have |
| Reactions, pins, flags, tags | `reactions <msg_id...>`, `pins <chat_id>`, `flags`, `tags [tag]`, `shortcut` (chats pinned to the top) |
| Pending scheduled messages | `scheduled <chat_id>` |
| Translate | `translate <text> --to en` (default `zh`), `translate --msg <msg_id...>` |
| Link to messages | `message-link <chat_id> <msg_id...>` |
| My own chat | `self-chat`; exits 1 with `还没有与自己的会话…` when there is none yet (sending to `user:<own user_id>` creates it), or with `查找私聊失败: …` when the lookup failed |

Prefix each with `larkx-cli`. Most take `--json`; `history`, `get`, `thread`, `unread` and `read-status`
take `--names` to show people by name.

```bash
larkx-cli history <chat_id> --since '2026-10-01 09:00' --until '2026-10-01 18:00' --count 200 --names --json
larkx-cli search-messages --at-me --since 3d --chat-type group --json
larkx-cli thread <root_id> --names --json
```

- `history` returns the latest `--count` messages in the range. When exactly that many come back, there
  may be earlier ones; raise `--count`. In topic groups, replies are in `thread`.
- Message search lags behind: something sent a moment ago may not be found yet. Use `history` for that.
- `chats` and `messages <chat_id>` read only the local database that `listen` and `--save` fill. For current
  data use `chat-list` and `history`.

Attachments, saved to a local path:

```bash
larkx-cli download <msg_id> -o ./report.pdf      # a file, image, video or voice message
larkx-cli download <msg_id> -o ./images/         # a rich-text message: a directory for all its images
larkx-cli folder <msg_id> -r                     # what is in a folder or archive (zip) message
larkx-cli download <msg_id> --key <key> --chat <chat_id> -o ./a.txt   # one file from it
```

## Writes: sending

Confirm account, recipient and exact content first. Everyone in the chat sees the message.

```bash
larkx-cli send <chat_id> '周五上线' --cid <unique-string>
larkx-cli send user:<user_id> '你好'
larkx-cli send <chat_id> '见 [方案](https://example.com)' --links
larkx-cli send <chat_id> "$(cat note.md)" --md --title '周报' --attach ./a.pdf,./b.png
larkx-cli send <chat_id> '同意' --reply <msg_id>        # quote reply
larkx-cli send <chat_id> '跟进' --root <root_msg_id>    # reply in a thread
larkx-cli send-image <chat_id> ./shot.png               # also send-file, send-video (MP4), send-audio (Ogg/Opus)
larkx-cli schedule <chat_id> '开会了' --at '2026-10-15 09:30'
larkx-cli forward <msg_id> <chat_id> <chat_id>          # --thread forwards the whole thread
```

- Success prints `已发送 msg_id=…`. Keep that id for `recall`, `edit` or `message-link`.
- `--cid` is an idempotency key: sending again with the same one never produces a second message. Set one
  whenever you might retry.
- `--md` renders headings, lists, code, quotes, bold and links. `![alt](path)` is uploaded and shown inline;
  local paths must be relative to the current directory, without `..`.
- An @mention needs structured text; the last argument is the plain-text summary:

  ```bash
  larkx-cli send <chat_id> --rich '{"blocks":[{"runs":[{"at":{"user_id":"<user_id>","text":"@同事甲"}},{"text":" 请看一下"}]}]}' '@同事甲 请看一下'
  ```

- A chat holds one pending scheduled message at a time. `scheduled <chat_id> --cancel <msg_id>` cancels it,
  `--reschedule <msg_id> --at <time>` moves it.

## Writes: existing messages and state

| Command | Who notices |
|---|---|
| `edit <msg_id> <text>` (`--md`, `--links`, `--rich`) | Everyone: replaces the whole message, shown as edited; own messages only |
| `recall <msg_id...>` | Everyone; own messages, or others' where the account is a group admin |
| `react <msg_id> THUMBSUP` (`OK`, `DONE`, …; `--remove`) | Everyone |
| `pin <chat_id> <msg_id>` (`--remove`) | Everyone in the chat |
| `read <chat_id> <msg_id...>` | Senders see it as read; everything up to the newest given message is marked |
| `flag <msg_id...>`, `mute <chat_id...>`, `shortcut <chat_id,...>` (each with `--remove`) | Only the account itself |
| `tags --create <name>`, `tags <tag> --add <chat_id,...>` (`--rename`, `--remove`, `--delete`) | Only the account itself |

Reading messages with `history`, `get`, `unread` and the like does not mark them as read; only `read` and
`listen` do.

## Writes: groups

| Command | Effect |
|---|---|
| `group create <name> --members <user_id,...>` (`--desc`, `--topic`) | Creates a group and adds the people |
| `group add <chat_id> <user_id...>`, `group remove <chat_id> <user_id...>` | Adds or removes members |
| `group rename <chat_id> <name>` (`--desc`) | Changes the name or description |
| `group admin <chat_id> <user_id...>` (`--remove <user_id,...>`) | Changes admins |
| `group moderation <chat_id> anyone\|admins\|whitelist` (`--add`, `--remove`) | Changes who may post |
| `group requests <chat_id> --approve <user_id,...>` or `--reject <user_id,...>` | Answers join requests |
| `group link <chat_id>` (`--days`, `--forever`) | Creates a link that lets people join |
| `group nickname <chat_id> [name]` | Sets the account's nickname there, or clears it |

## Receiving messages

Confirm first: `listen` can mark messages as read, and with `--agent` it replies to people.

```bash
LARKX_MARK_READ=false larkx-cli listen
```

`listen` runs until stopped (Ctrl-C), saves every message of every chat into the local database, and fills
in what it missed after reconnecting. Each message is logged to stderr; query them from another process
with `larkx-cli messages <chat_id> --json`. It has no time or count limit, so run it in the background and
stop it when done. For a one-off question, `unread` or `history` is enough.

- By default it **marks everything it receives as read**, which hides the unread badges and tells senders the
  person has read their messages. Set `LARKX_MARK_READ=false` unless the user wants that.
- `listen --agent` hands messages to a local Claude Code started with `--dangerously-skip-permissions`,
  which replies as the person. Start it only on the user's explicit request, with trigger filters
  (`LARKX_TRIGGER_PREFIX` and others) and [permission rules](setup.md#command-permissions) agreed on.

## Raw interfaces

`larkx-cli api <type_name> '<json>'` calls any gateway request, `larkx-cli web <METHOD> <path> ['<json>']`
any web app API on the tenant's domain. Use them only when no command covers the job. Request type names are
in [`assets/cmd_map.json`](https://github.com/fnfun/lark-agent-x-ts/blob/main/assets/cmd_map.json). Both can
change data in ways the commands above never do: treat every call as a write that needs confirmation, unless
it is clearly a read.

```bash
larkx-cli api chats.PullChatsByIdsRequest '{"chatIds":["<chat_id>"]}'
larkx-cli web GET /space/api/user/
```
