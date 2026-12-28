# Tasks and calendar

Prefix every command with `larkx-cli`.

## Tasks

Tasks, task lists and sections are named by guid, the first column of each listing.

| Read | Command |
|---|---|
| My tasks | `task list` (open ones; `--done`, `--all`) |
| Tasks in a task list | `task list --list <list_guid>` |
| Search by title | `task search <keyword>` |
| Details, subtasks, comments | `task get <guid...>`, `task subtasks <guid>`, `task comments <guid>` |
| Task lists and their sections | `task lists`, `task list-search <keyword>`, `task sections <list_guid>` |

All of them take `--json`. An attachment listed by `task get` downloads with
`larkx-cli doc download <token> -o <path>`.

Writes (confirm first; assignees and followers are notified):

```bash
larkx-cli task create '写周报' --due '2026-11-20 18:00' --remind 30 --assignees <user_id>
larkx-cli task update <guid> --title '写月报' --due none
larkx-cli task complete <guid>                 # --reopen undoes it
larkx-cli task comment <guid> '已处理'
larkx-cli task attach <guid> ./report.pdf      # undo with: task detach <guid> <token>
```

- `task create` also takes `--desc`, `--all-day`, `--followers`, `--parent <guid>` and `--list <list_guid>`.
- On `update`, `--assignees` and `--followers` **replace** the whole list. Read the current one with
  `task get` and include the people who should stay.
- `--remind` is minutes before the due time; `none` clears `--due` or `--remind` on `update`.

Task lists and sections (confirm first):

| Goal | Command |
|---|---|
| New task list | `task list-create <name>` |
| Put tasks in a list, or move them to another section | `task list-add <list_guid> <guid...>` (`--section`) |
| Take tasks out of a list (the tasks stay) | `task list-remove <list_guid> <guid...>` |
| Add or rename a section | `task section-add <list_guid> <name>`, `task section-rename <list_guid> <section> <name>` |
| Remove a section (its tasks move to the default one) | `task section-rm <list_guid> <section>` |

Deletions, for everyone involved (confirm first):

| Command | Effect |
|---|---|
| `task delete <guid...>` | The tasks disappear for all assignees and followers |
| `task list-delete <list_guid>` | Deletes the list **and its tasks that have no other assignee** |

## Calendar

Events are named by `key`, the first column of `cal agenda` and `cal search`. Commands use the primary
calendar unless given `--calendar <id>` (from `cal calendars`).

| Read | Command |
|---|---|
| Agenda | `cal agenda` (today; `--days 7`, or `--since` / `--until`) |
| Event details | `cal get <key>` |
| Search | `cal search <keyword>` (`--since`, `--until`) |
| Is someone free | `cal busy <user_id...> --start '2026-11-20 15:00' --end '2026-11-20 16:00'`: one answer for the whole range, `忙` or `空闲` |

All of them take `--json`; event times in it are in milliseconds.

Writes (confirm first):

```bash
larkx-cli cal create '方案评审' --start '2026-11-20 15:00' --end '2026-11-20 16:00' --location 会议室
larkx-cli cal create '站会' --start '2026-11-20 10:00' --rrule 'FREQ=WEEKLY;COUNT=4'
larkx-cli cal update <key> --start '2026-11-20 16:00' --end '2026-11-20 17:00'
```

- Events are created without attendees. There is no command for inviting people, booking rooms or answering
  invitations; say so instead of improvising.
- `--end` defaults to one hour after `--start` on `create`. On `update`, give both when moving an event, since
  only the given fields change.
- `update` has no option to choose which occurrences of a recurring event change, and which ones it changes is
  not certain. Tell the user so and get their confirmation before updating one, then check with `cal agenda`.

Deletions (confirm first). For a recurring event this deletes **the whole series** unless one occurrence is
named:

```bash
larkx-cli cal delete <key>                                              # the event, or the whole series
larkx-cli cal delete <key> --at '2026-11-20 10:00'                      # that occurrence only
larkx-cli cal delete <key> --at '2026-11-20 10:00' --scope future       # it and the ones after
```
