# Using it as a TypeScript library

For code that runs in Node (22.19 or later) or Bun. It shares logins and accounts with the command line, so
log in with `larkx-cli auth qr` first ([setup.md](setup.md#log-in)). For a one-off job, use the command line.

It is not on npm. Install it from Git, pinned to a commit:

```bash
npm install 'git+https://github.com/fnfun/lark-agent-x-ts.git#<commit>'
```

```ts
import { Docs, docRef, LarkAuth, LarkClient, Tasks, WebSession } from 'lark-agent-x-ts';

const auth = new LarkAuth();            // the account in effect; or new LarkAuth('/path/to/credentials.json')
const client = await LarkClient.create(auth, { permissions: { allow: ['query'], deny: ['*'] } });

// Reads
const unread = await client.unreadChats();
const messages = await client.historyRange('<chat_id>', { since: Date.now() - 3_600_000, limit: 50 });
const names = await client.userNames(messages.map((m) => m.from_id));
const tasks = await new Tasks(client).list();
const doc = await new Docs(new WebSession(auth)).read(docRef('<docx link>'));

// A write, refused by the rules above: throws PermissionDenied
await client.sendMessage('<chat_id>', { text: '周五上线' }, { cid: '<unique-string>' });
```

- **Permissions are off by default.** Without `permissions`, every method is allowed. Pass rules as above, or
  `true` for the same rules as the command line. They cover `LarkClient`, `Tasks` and `Calendar`, but **not**
  the classes built on `WebSession` (`Docs`, `DocEditor`, `Wiki`, `Sheets`, `Base` and others).
- `client.directChat(userId)` and `client.selfChat()` create the chat when there is none, and are checked as
  `send`. To only look for one, use `client.findDirectChat(userId)`, which returns `null` when there
  is none and throws when the lookup fails or the server's answer leaves it open.
- Code that writes needs the user's confirmation just as commands do, both when you run it and in what it does
  on its own later.
- Receive messages with `client.connectWebsocket(onMessage)`. It returns or throws when the connection closes;
  reconnecting is up to the caller, and `client.missedMessages(since)` fetches what arrived in between. Unlike
  `larkx-cli listen`, it does not mark anything as read.
- Logs go to stderr unless `setLogSink` redirects them.
- When bundling into a Bun single-file executable, add `import 'lark-agent-x-ts/bun-assets'` at the entry point.

| Error | Meaning |
|---|---|
| `AuthExpired` | Log in again |
| `NetworkError` | Server unreachable; the login may be fine |
| `HttpError` | Non-2xx response; the server's reason is in `reason` |
| `SendUnconfirmed` | Accepted, but no message id came back; resend with the `cid` it carries |
| `PermissionDenied` | Refused by the rules; see `permission` and `rule` |
| `OverwriteFailed` | Replacing a document's body failed midway; `state` says what the document holds now |

`sendMsg`, `sendPost` and `sendRich` return `null` on failure instead of throwing; prefer `sendMessage`.

More methods and examples are in the
[repository README](https://github.com/fnfun/lark-agent-x-ts#using-as-a-library); the exported types are in
[`src/index.ts`](https://github.com/fnfun/lark-agent-x-ts/blob/main/src/index.ts).
