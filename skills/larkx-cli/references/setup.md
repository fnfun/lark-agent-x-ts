# Setup: install, log in, accounts, permissions

## Contents

- [Install](#install)
- [Log in](#log-in)
- [Accounts](#accounts)
- [Configuration](#configuration)
- [Command permissions](#command-permissions)

## Install

There is no npm package and no prebuilt download; the binary is built from source with
[Bun](https://bun.sh) 1.3 or later. Ask the user before installing anything.

```bash
git clone https://github.com/fnfun/lark-agent-x-ts.git
cd lark-agent-x-ts
bun install
bun run build                  # → dist/larkx-cli, about 64MB, for the current platform
```

Put `dist/larkx-cli` on the PATH, then check with `larkx-cli --version`. Without building, run any command
from the repository as `bun src/cli/main.ts <command>`.

## Log in

```bash
larkx-cli auth qr                    # Feishu (feishu.cn), or the region of the existing login
larkx-cli auth qr --region lark      # Lark, the international version (larksuite.com)
```

The account's owner scans the code with the Feishu or Lark app and confirms. The command prints the code
in the terminal, saves it as a PNG at the path it prints, and refreshes it up to 6 times at 45 seconds
each, so it can run for 4 to 5 minutes. Either ask the user to run it in their own terminal, or run it in
the background and show them the PNG; when a line `[2/6] 二维码已刷新…` appears, the old code no longer
works. Success prints `登录成功,凭证已保存: …`.

`auth qr` and `auth import` replace the login of the account in effect, so confirm which account that is
first. To add another person's or tenant's account, give it
a new name (see [Accounts](#accounts)) instead of logging in over the existing one.

`larkx-cli auth import` logs in with a browser cookie instead. It asks for the cookie on the terminal, or
reads `--file <path>`. The user should run it themselves: a cookie is the login session and does not belong
in a chat or, through `--cookie`, in shell history.

## Accounts

Each account has its own login, message database and permission rules. The one in effect is, in order:
`--account <name>` before the command, the `LARKX_ACCOUNT` variable, the one chosen with `account use`,
then `default`.

```bash
larkx-cli account list                            # * marks the one in effect; --json for all fields
larkx-cli account current                         # just the name
larkx-cli --account work auth qr --region lark    # log a new account in under the name "work"
```

Names may contain letters, digits, `_`, `.` and `-`. `--account` after the command is an error.

These change or delete local state, so confirm first:

| Command | Effect |
|---|---|
| `larkx-cli account use <name>` | Changes the default account for everything on the machine that runs `larkx-cli` (`default` switches back) |
| `larkx-cli account rm <name> --yes` | Deletes the account's login, message database and rules for good |

## Configuration

`larkx-cli config` prints the effective settings. They come from environment variables, or a `.env` file in
the current directory, so the same command can behave differently in another directory. The ones that
matter most:

| Variable | Default | Meaning |
|---|---|---|
| `LARKX_ACCOUNT` | empty | Account to run as |
| `LARKX_HOME` | `~/.larkx` | Data directory of all accounts |
| `LARKX_REGION` | `feishu` | Region of a first login, `feishu` or `lark` |
| `LARKX_MARK_READ` | `true` | Whether `listen` marks received messages as read |
| `LARKX_ALLOW`, `LARKX_DENY` | empty | Command permissions, below |
| `LARKX_OWN_DOCS_ONLY` | `false` | `true` refuses to edit documents the account did not create |

The full list is in the
[repository README](https://github.com/fnfun/lark-agent-x-ts#configuration).

## Command permissions

Every command belongs to a group and can be allowed or denied by name or by group. With no rules,
everything is allowed. `larkx-cli permissions` shows each command, its group and whether it can run
(`--json` for a machine-readable list).

| Group | What it covers |
|---|---|
| `local` | Reads of local data |
| `query` | Reads from Feishu / Lark |
| `outbound` | New messages, comments and tasks that others receive |
| `modify` | Changes to existing messages, documents, tasks and tables |
| `organize` | Your own organizing: flags, mute, tags, new documents, calendar events |
| `manage` | Group management and document link sharing |
| `destroy` | Deletions |
| `system` | Login, `listen`, `api`, `web`, switching accounts, editing the rules |

```bash
LARKX_DENY='*' LARKX_ALLOW=local,query larkx-cli unread          # reads only
LARKX_DENY=manage,destroy,recall larkx-cli task list             # everything except these
```

Each subcommand has its own name, such as `task.attach` or `cal.get`. Up to version 0.10.1, `cal get` went by
`cal.agenda`, `task subtasks` by `task.get`, `task attach` and `task detach` by `task.update`, and
`task list-search` and `task sections` by `task.lists`; rules written for those may need the new names added.

The most specific rule wins (`group.rename`, then `group`, then its permission group, then `*`), and deny
wins at the same level. Names must be ones `larkx-cli permissions` lists; an unknown name makes every
command fail. Rules saved for an account with `larkx-cli permissions edit` replace `LARKX_ALLOW` and
`LARKX_DENY` entirely; check the first line of `larkx-cli permissions` to see which apply.

`permissions edit` is interactive and for the user, not for an agent. When a command is denied (exit 126),
report it. Do not loosen the rules or reach the same result through `api` or `web`.
