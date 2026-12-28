# Release plan

English | [简体中文](roadmap.zh-CN.md)

Drawn up 2026-11-10. The reference for comparison is the shortcut commands and the `internal/registry/catalog/services/*.json` API catalog of the official [larksuite/cli](https://github.com/larksuite/cli) v1.0.99 (commit `1bfdcc2`, 2026-11-04); this project's current state is taken from `src/` as of v0.1.0.

## Scope rules

- **Only what the user identity can use counts.** Bot-only features are out: IM urgent notifications (`urgent_*`), merged forwarding (`merge_forward`), card updates (`messages patch`), `event +subscribe`; meetings' `+meeting-join` / `+meeting-leave` / `+meeting-end` / `+meeting-invite`; task agents (the 3 such as `agent register_agent`); `application` slash commands. The official `+messages-edit` works only with the bot identity; this project can already edit as the user.
- **Anything that needs audio/video is out**: in-meeting operations (screenshots, countdowns, in-meeting chat and reactions, in-meeting events), uploading and downloading Minutes audio/video (`minutes +upload` / `+download`). Meeting records, meeting notes, transcripts, and the text content of Minutes are all in.
- **No goal of one-to-one parity.** The official CLI has about 600 operations available to the user identity; pick by how often agents use them, and fall back to the passthrough commands for whatever isn't wrapped (`larkx-cli api` calls the gateway, and `larkx-cli web`, new in v0.3, calls web APIs).
- Everything uses the web login session (the cookie obtained by QR-code login); no app is created and OpenAPI isn't used.

### Channels

This project has no OpenAPI, and each domain's protocol comes from a different source, which determines the difficulty:

| Channel | Description | Risk |
|---|---|---|
| Gateway (existing) | Request types already in `assets/cmd_map.json`, protobuf, the same path as IM | Low: only the fields need testing for real |
| Gateway (to be extracted) | Also gateway protobuf, but defined in the frontend bundles of web apps such as Calendar and Mail; the current protocol pipeline only extracts the messenger bundles | Medium: extend `scripts/proto-pipeline/` first |
| Web API | The HTTP + JSON APIs of each business web app (Docs, Approval, OKR, Minutes, etc.), with the login cookie and csrf | Medium: extract paths from the frontend code, then test with read-only requests |
| Collaborative-editing channel | Editing docs, sheets, Base, and slides in the browser goes through real-time collaboration (changesets), not ordinary HTTP write APIs | High: possibly only read-only + import-style creation / whole-document overwrite |

## Overview

"Official scale" is the number of shortcuts available to the user identity + the number of catalog APIs (the two overlap). Apart from passthrough, nothing outside IM is implemented in this project.

| Domain | Official scale | This project | Channel | Version |
|---|---|---|---|---|
| IM | 25 + 46 | Main flows complete; missing a set of filter dimensions and group settings, see below | Gateway (existing) | v0.2 |
| Contacts | 3 + 1 | Name resolution only | Gateway (existing): `users.PullUserProfileRequest` etc. | v0.2 |
| Tasks | 17 + 36 | None | Gateway (existing): about 150 `todo.*` / `todo.v1.*`, covering create, update, delete, complete, comments, tasklists, sections, custom fields, members | v0.3 |
| Docs / Drive / Wiki / Markdown files | 15 + 40 + 13 + 5, 35 APIs | None | Gateway (existing) has only the document list, metadata by URL, document creation, and universal search (`usearch.UniversalSearchRequest`); content, Drive, and Wiki go through web APIs; content editing goes through the collaborative-editing channel | Reading and non-collaborative writes v0.4, editing v0.6 |
| Calendar | 14 + 18 | None | Gateway (existing) has only calendars, free/busy, meeting rooms, and RSVP replies; event create/update/delete and attendees are in the Calendar app's bundles and need extracting first | v0.5 |
| Sheets | 66 + 8 | None | Web API + collaborative-editing channel | v0.6 |
| Base | 117 | None | Web API + collaborative-editing channel | v0.6 |
| Mail | 29 + 57 | None | Gateway (existing) has only metadata and feed-related requests; sending/receiving, drafts, and folders are in the Mail app, possibly gateway (to be extracted) or possibly web API | v0.7 |
| Approval | 14 | None | Web API (the gateway only has the to-do count) | v0.7 |
| Meeting records / Minutes / meeting notes | 9 + 8 + 2 (excluding bot and audio/video) | None | Web API | v0.8 |
| OKR | 20 + 23 | None | Web API (separate site) | v0.8 |
| Attendance | 1 | None | Web API | v0.8 |
| Slides / Whiteboard / Mindnotes | 13 + 4 + 2, 13 APIs | None | Web API + collaborative-editing channel | v0.9 |
| Miaoda | 98 | None | Web API (separate site, authentication method to be confirmed) | v0.9 |

## Versions

Each version can be released on its own: when a version is done, run the full verification and update the README and the "New" row of `docs/compat.md` before starting the next. For web API versions, the first step is always to extract the APIs and test read-only calls for real, recording the findings in the header comment of the corresponding module (API source, test date).

### v0.2: Completing IM and contacts

All of these are gateway (existing) requests; no new foundation is needed.

First batch (biggest payoff for the agent):

- Direct messages by user: `send` / `send-image` / `send-file` / `history` accept `--user <user_id>`, which is turned into a direct (p2p) chat_id via `createChat`.
- More message search filters: `search-messages` gains `--at-me`, `--at <user_id>`, `--attachment <type>`, `--chat-type`, `--sender-type`.
- User profiles: `larkx-cli user <user_id>` prints department, email, status, and signature; `larkx-cli search-users` supports filters for "people I've chatted with", "external users", and "departed"; `larkx-cli search-bots` searches bots.
- Chat list: `larkx-cli chat-list` lists group chats and direct chats from the server (sorted by activity, `--exclude-muted`). `chats` is a fork command and stays unchanged, reading only the local database.
- Group search and group info: `larkx-cli chat-search` (by group name, `--member`, `--managed`, `--mode`); `larkx-cli group info <chat_id>` (owner, member count, description, mode).

Second batch (group settings and sending details):

- Mute: `larkx-cli mute <chat_id...>` (`--remove`, `--at-all`).
- Group nickname: `larkx-cli group nickname`.
- Group admins: `larkx-cli group admin add/remove`.
- Who can speak: `larkx-cli group moderation`.
- Join requests: `larkx-cli group requests` (`--approve` / `--reject`).
- Group share link: `larkx-cli group link`.
- Tag management: `tags` gains create, rename, delete, add, remove.
- Sending videos (with a cover) and voice messages; images in `--md` uploaded automatically; the attachment area of rich text.
- Forwarding a whole thread (`forward --thread`; the protocol shape needs packet capture); listing and downloading the files inside folder messages.
- Experience items: `history`'s `--order` and `--reactions`; the insert position for `shortcut`.

Acceptance: read-only commands tested for real on a real account; write operations only in `larkx-cli self-chat` and a self-created test group.

**Status (2026-11-10, done).** As built, a direct chat is addressed as `user:<user_id>` in the `<chat_id>` position rather than with `--user` (the argument parser cannot drop a positional when an option is present), and `chat-search` has no `--managed` (the server's group filter has no such field).

- Tested on the real account (reads; writes only to the self chat and to a group and a tag created for testing that only include me, undone afterwards): every first-batch command; `send-video` / `send-audio` (bytes downloaded back identical, durations as expected; the server keeps voice durations in whole seconds, so they are rounded); `send --md` inline images and `--attach`; `forward --thread`; `history --order/--reactions`; `mute` (with `--at-all`), `group nickname` (shown by `members`, read from the member list's `metas`), `group moderation`, `group link`, `tags` editing.
- Implemented from the protocol definitions and covered by fake-server tests that encode requests strictly against the real definitions, but **not tested for real**, because testing them would involve other people: `group admin` (needs another member) and `group requests --approve/--reject` (needs someone applying).
- Moved: listing folder messages needs `media.v1.*` definitions that the current pipeline does not extract (the names are in `cmd_map.json`, the definitions are not), so it moves to v0.3 together with the pipeline extension. Done since 2026-11-13 (`larkx-cli folder`, library `LarkClient.listFolder`): the `media.v1` browse request turned out to be handled inside the desktop SDK (the web gateway answers "command not found"), and the web client instead calls the file host's `GET /api/folder/browse` (protobuf `pan.BrowseFolderResponse`, at most 50 per page); the same host unpacks archive file messages (`/api/package/uncompress`), which `folder` also lists. Tested on both accounts with zips sent to the self chat (paging with 60 files, a subfolder, downloading a file inside with `download --key`); a folder message proper could not be made, since only the desktop client's chunked uploader sends one, so it rests on the web client reading its content as a `FileContent` whose key is the folder key. Dropped: `shortcut` insert position, because how the server treats `position` can only be learned by writing on the real account.

### v0.3: Multi-domain foundation + tasks

Foundation (every later version depends on it):

- **Web login session verification**: confirm one by one whether the cookie from QR-code login can directly call the web APIs of Docs, Drive, Wiki, Calendar, Mail, Approval, OKR, Minutes, Attendance, and Miaoda, and what csrf or secondary ticket exchange each needs. Record the findings as an availability table in the header comment of `src/web.ts`. Domains that turn out to be unusable get their later versions adjusted at this point.
- **`src/web.ts`**: the web API client. Handles tenant domains, cookies, csrf, and redirect-based ticket exchange; maps errors to `AuthExpired`, `NetworkError`, `HttpError`; doesn't use `Bun.*`, so it runs under Node.
- **`larkx-cli web <METHOD> <path> [json]`**: web API passthrough, in the `system` group.
- **Protocol pipeline extension**: `scripts/proto-pipeline/` supports extracting the frontend bundles of apps such as Calendar and Mail; outputs still go into `lark_all.binpb`, with additions to the core subset as needed.
- **Code organization**: new domains go in `src/domains/<domain>.ts` (library) and `src/cli/<domain>.ts` (commands); `LarkClient` keeps only IM. The library entry point exports by domain.
- **Command shape**: `larkx-cli <domain> <action>`, with domain names `task`, `doc`, `drive`, `wiki`, `md`, `sheet`, `base`, `cal`, `mail`, `approval`, `vc`, `minutes`, `okr`, `attendance`, `slides`, `board`, `apps`, none of which clash with fork commands. All commands support `--json`.
- **Permissions**: every new command (or "command.action") is registered in `src/permissions.ts`. The descriptions of the existing groups are broadened from IM wording to general wording. Also add a `destroy` group for delete operations (deleting documents, deleting records, deleting events, moving mail to the trash), so that a "can write but can't delete" rule takes a single line.

Tasks (the first new domain done over the gateway, used to validate the foundation):

- My tasks, tasks related to me, search.
- Create, update, complete, reopen, delete.
- Subtasks and parent tasks, assignees and followers, reminders, comments, attachments.
- Tasklists: create, search, members, add tasks to a tasklist, sections.

Acceptance: `bun test` (fake server); read-only queries on a real account; write operations only in a self-created test tasklist.

**Status (2026-11-10, done).**

- Foundation: the pipeline extracts namespaces registered as arrays, so every `*.v1` definition is available (`cmd_map.json` and the core assets are unchanged); the web login availability table (top of `src/web.ts`); `WebSession` and `larkx-cli web`; command groups in the CLI entry; the `destroy` permission group; helpers shared by command files in `src/cli/common.ts`.
- Tasks: `larkx-cli task list/search/get/subtasks/create/update/complete/delete/comment/comments/lists/list-create/list-delete` and the library's `Tasks`, all tested on the real account with tasks and lists created for the test and deleted afterwards. How the protocol behaves (which requests work, the commit encoding of edits, due times in seconds) is at the top of `src/domains/task.ts`.
- Added on 2026-11-13, on both accounts with lists and tasks created for the test and deleted afterwards: the tasks in a task list (`task list --list`, `Tasks.listTasks`; `GetContainerMetaDataAndGroupInfoRequest` gives every task by section, while very large lists that the server wants loaded asynchronously are reported as an error, since `LoadContainerTasksRequest` answered empty), one reminder in minutes before the due time (`--remind`; creating with two answers error 121005; that the unit is minutes rests on the account's default offset of 30 and the OpenAPI's `relative_fire_minute`, as no reminder notification could be observed on the test tenants), and attachments (`task attach/detach`, Drive mount point `task`; the attachments commit adds and removes entries by guid). Also searching task lists, putting existing tasks into a list or taking them out, and sections (`task list-search`, `list-add/list-remove`, `sections`, `section-add/rename/rm`). Not done: list members (involves other people). `task list` / `get` no longer show deleted tasks, which the server still returns emptied. Details at the top of `src/domains/task.ts`.
- Findings for later versions: Approval and Attendance return 404 on the test tenant, and Miaoda has no entry on Lark (international); the test account has no docs or calendar data, so those versions create test resources to read and write.

### v0.4: Docs, Drive, Wiki (read + non-collaborative writes)

- Search: documents, wikis, sheets, via universal search.
- Reading content: `larkx-cli doc fetch <url|token>` outputs Markdown. Converting the docx block structure to Markdown has to be written by hand; first check whether the web API's block format can be fed to an existing conversion library.
- Downloading images and attachments in documents, listing version history.
- Drive: list folders, metadata, upload, download, create folders, copy, move, delete, rename, import (Markdown, Word, Excel into online documents), export.
- Comments: list, post, reply, resolve.
- Permissions: view and add/remove collaborators, public sharing settings, request access.
- Wiki: space list, node tree, resolve a node by URL, create nodes, move, copy, delete, space members.
- Markdown files: create, fetch, overwrite, diff.
- Digital twin: when it receives a document link, automatically fetch the content into the prompt (with a size cap). Done on 2026-11-13, see the compat table (`docs/compat.md`, digital twin prompt); checked on both accounts with a link sent to the self chat.

New documents are created via "import Markdown" first, without depending on the collaborative-editing channel.

**Status (2026-11-10, partly done).** Docs' web API paths and request shapes come from the Docs web app's JavaScript (preloaded and lazily loaded chunks; paths are `/space/api/...` on the tenant). Done and tested on both test accounts (Lark and Feishu) with documents and folders created for the test and moved to the trash afterwards: `larkx-cli doc search/ls/create/import/rm/fetch` and the library's `Docs`; `fetch` converts a docx to Markdown (checked by importing Markdown and reading it back); `WebSession` sends Docs' CSRF token and form / multipart bodies. How the API behaves is at the top of `src/domains/docs.ts`, the block format at the top of `src/domains/docx-markdown.ts`.

- Added on 2026-11-11, tested the same way on both accounts: `rename`, `mv`, `cp`, `trash` / `restore`, `upload` (blocks for files over 4 MB) / `download`, `export` (docx → docx / pdf, sheet → xlsx), comments (`comments` / `comment` / `reply` / `resolve` / `comment-rm`, library `DocComments`) and sharing (`sharing` / `set-link`, library `DocPermissions`). Widening a test document's link scope was blocked by the session's safety check, so `set-link` was only checked by setting the scope it already had. Comment and permission details are at the top of `src/domains/doc-comments.ts` and `src/domains/doc-permissions.ts`.
- Wiki, added on 2026-11-11: `larkx-cli wiki spaces/ls/get/create/rename/mv/cp/rm` and the library's `Wiki`; the `doc` commands take wiki links (resolved to their document). Tested on the Feishu account's personal library with pages created for the test and deleted afterwards; the Lark account has no spaces, and creating one answered 920004103 on both accounts (the web app's own request could not be captured: it is not seen by the browser's network events or page hooks), so creating spaces is not offered. Details at the top of `src/domains/wiki.ts`.
- Not done: adding or removing collaborators and space members (involves other people), and creating spaces (see above). Diffing a Markdown file against a local draft was added on 2026-11-13 (`doc diff <file> <local>`, a Myers line diff written in the project, output checked against `diff -u`; both accounts). Markdown files themselves are Drive files: `doc upload` creates one, `doc cat` reads it, `doc upload --replace` overwrites it as a new version.

### v0.5: Calendar

- Events: agenda for today or a given range, details, search.
- Create, update (add/remove attendees), delete (recurring events by scope), transfer the organizer, reply to invitations, join via a share link.
- Free/busy lookup and common free time for multiple people, suggested time slots, finding meeting rooms.
- Meetings and meeting notes linked to events.

Prerequisite: v0.3's protocol pipeline extension must be able to extract the event create/update/delete requests from the Calendar app.

**Status (2026-11-10, mostly done).** `larkx-cli cal calendars/agenda/get/create/update/delete` and the library's `Calendar`, tested on the Feishu test account with events created for the test and deleted afterwards. Events go through the calendar web app's `calendarweb` commands (1002001 list, 1002003 create, 1002004 update, 1002005 delete, 1002006 fetch by id), which the cmd map lacks and `LarkClient.command` calls by number; the `calendar.v1.*` numbers in the same app answer "command not found". Details at the top of `src/domains/calendar.ts`.

- Added on 2026-11-13, on both accounts with events created for the test and deleted afterwards: event search (`cal search`, `Calendar.search`; the web app's SEARCH_CALENDAR_EVENT, 1010036, with an optional time range) and whether people are busy over a range (`cal busy`, `Calendar.busy`; `calendarevents.GetBusyUserRequest` on their primary calendars, found with WEB_GET_USER_ATTENDEES_BY_USER_IDS, 1002008; an empty answer means free, which is likely what the legacy request's empty packet meant). Only checked on my own calendar, since asking about others is a read but needs someone else's schedule to compare against.
- Recurring events, added on 2026-11-13 on both accounts with series created for the test and deleted afterwards: `cal create --rrule`, `agenda` lists every occurrence (the web listing returns a series once at its first start, so occurrences now come from the gateway's `QueryInstanceRequest`, which expands the rule with exceptions applied; before this, `agenda` showed a series at its first date and a deleted occurrence as an event), and `cal delete --at --scope this|future|all`.
- Not done: attendees (inviting others), RSVP, suggested times, meeting rooms. Meeting notes linked to events are skipped under the "both platforms" rule: `calendarevents.GetInstancesInfoRequest` reports `inNotesFg` true on the Feishu account and false on the Lark one, where attaching a notes doc (`CreateNotesDocRequest` then `SaveInstanceNotesRequest`) answers "creatorUserID not in fg" (checked 2026-11-13). Attendees and RSVP would involve other people; the server answers busy or free for a whole range, not the busy intervals that suggesting times needs. Meeting rooms: the gateway has the requests (`calendarevents.PullBuildingsRequest`, `PullMeetingRoomsInBuildingRequest` ...), but neither test tenant has any rooms set up (queried 2026-11-13, empty), so there is nothing to check against.

### v0.6: Collaborative editing: docs, sheets, Base

Before starting, evaluate the collaborative-editing channel: which frames editing uses, whether only deltas can be sent, how conflicts are handled. Depending on the findings, choose one:

- **Feasible**: partial updates, appends, and image insertion for docs, cell reads/writes for sheets, and record create/update/delete for Base all go through the collaborative-editing channel.
- **Too costly**: fall back to read-only + import-style creation / whole-document overwrite, or switch to the official OpenAPI (which requires creating an app and would change this project's positioning). At that point, you'll be asked to decide.

Scope (picked by how often agents use them; everything else falls back to passthrough):

- Docs: partial updates, appends, inserting image attachments, rolling back history.
- Sheets: sheet list and info, reading/writing ranges, CSV import/export, find and replace, inserting/deleting rows and columns, creating spreadsheets.
- Base: create/read/update/delete for tables, fields, and records, view list and filters, record search, attachments, data queries. Dashboards, forms, automations, roles, and app mode are large and little used, and are not in this version.

**Status (2026-11-11, Base, sheets and docs done).** The channel is usable over plain HTTP: `POST /space/api/rce/messages` carries the same `USER_CHANGES` messages the web app sends over its WebSocket, with a client-chosen member id and no ticket, and the server answers `ACCEPT_COMMIT`. Message shapes were read off the web apps' own traffic in a headless Chrome (DevTools protocol) on resources created for the test, then replayed over HTTP.

- Base, done on both accounts: `larkx-cli base tables/fields/records/add/set/rm/field-add` and the library's `Base` (text, number, single and multi select with new options created on the fly, date, checkbox and URL cells). Details at the top of `src/domains/base.ts`.
- Base also lists views, reads records in a view's order and filters them by field values (locally, among the records read).
- Base also adds and removes tables and removes fields (since 2026-11-11, on both accounts): `larkx-cli base table-add/table-rm/field-rm`; tables go through a `BITABLE_BASE` message, see the top of `src/domains/base.ts`.
- Base records are also searched (`--search`, any field containing the text); like `--where`, it reads the whole table and filters locally before the limit applies.
- Base attachments, done on both accounts (2026-11-11): `larkx-cli base attach` and `Base.attach` upload files (mount point `bitable_file` on the Base) into an attachment field; the cell shape was read from what the server stored after it named the missing `id` key, and the web app shows the files.
- Base views are added (grid views) and removed since 2026-11-11, on both accounts: `larkx-cli base view-add/view-rm`.
- Base views are also added as kanbans, forms, galleries, calendars and gantts (`view-add --type`, since 2026-11-11 on both accounts, each checked in the web app).
- Base views also get sorting, grouping and filters (`larkx-cli base view-sort/view-group/view-filter`, since 2026-11-11 on both accounts, checked in the web app): `view.sortRecordsV2`, `view.setGroup`, `view.setFilter`. The server stores them but lists a view's records unfiltered and unsorted (the web app applies them), so `records --view` keeps the server's order.
- Base attachment fields are added too (`field-add --type attachment`, since 2026-11-13 on both accounts): the field is created like the others with type 17 and UI type `Attachment`, and the server fills in the same property (`{capture: []}`) as on the attachment field a new Base starts with; files attached into it read back.
- Base people fields, since 2026-11-13 on both accounts: `field-add --type person`, and `add` / `set` take user ids (names looked up through the gateway). The cell is `{users: [{userId, name, enName}]}`, read off what the server itself stores in a created-by field (the array forms tried before were all refused as `type_mismatch`); reads show the names, for created-by and modified-by fields too.
- Base link fields too (same day, both accounts): `field-add --type link` (`--link-table`, this table by default; the property is `{tableId, multiple: true}`), cells are the linked record ids, and reads show the linked records' text from the `displayValue` the server keeps current. Lookups and formulas are computed by the server, so there is nothing to write into their cells.
- Base formula and lookup fields (2026-11-13, both accounts, on Bases created for the test and deleted afterwards): `field-add --type formula --formula '[Price]*[Qty]'` (fields of the table written as `[name]`, turned into the server's `bitable::$table[..].$field[..]` references) and `--type lookup --from <table> --take <field> --match 'their field=our field;...' --rollup sum` and so on (searching another table or this one by conditions, `!=` allowed). The server works the values out and puts them in the snapshot's and every page's `formulaInfo`; `records` reads the results (it used to read them as empty). Shapes taken from the Base web app's code; details in the header of `src/domains/base.ts`.
- Not done for Base: server-side filters and search. The APIs are found (`ondemand/records` with a `localViewConfig`, `search-records`), but they only serve large tables the server loads on demand (`rank_page`); other tables get "table is not ondemand table". The test tenants cap a table at 2,000 rows (Lark) and 20,000 (Feishu), and a table imported up to the cap still loads in full, so no table to test on can be made. The web app filters such tables locally too, as `records --where/--search` does.
- Sheets, done on both accounts (the Feishu account was re-tested after logging in again): `larkx-cli sheet tabs/read/write/append/insert-rows/delete-rows/insert-cols/delete-cols` and the library's `Sheets`. Writes go through `v2/sheet/user_changes` (a protobuf of cell actions); reads export .xlsx and parse it, since the page's cell blocks use an undocumented encoding. Details at the top of `src/domains/sheet.ts`.
- Sheets also write formulas (since 2026-11-11, on both accounts; the server shifts their references when rows or columns are inserted or deleted): the web app sends each formula with a parsed form (references, reverse Polish tree, text pieces), which `src/domains/sheet-formula.ts` builds the same way; the server stores no result, and the web app computes it when the sheet is opened, which was checked in the browser on the Feishu account. Reads therefore show such formulas as `=formula`. References to other tabs carry the tab's id (since 2026-11-11, both accounts, checked computing in the browser).
- Sheets also find and replace (`larkx-cli sheet replace`, since 2026-11-11 on both accounts): the cells are read from the .xlsx export and the changed ones written back, skipping formula cells (the export marks them even when it shows their results).
- Sheets also add and remove tabs (`larkx-cli sheet tab-add/tab-rm`, since 2026-11-11 on both accounts); the page's tab list keeps a removed tab for about half a minute.
- Sheets also format cells (`larkx-cli sheet style`: bold, italic, underline, strikethrough, colours, alignment, font size; since 2026-11-11 on both accounts, checked in the browser and in the .xlsx export).
- Sheets also set number formats (`style --format`) and merge cells (`larkx-cli sheet merge`, `--undo`), since 2026-11-11 on both accounts.
- Sheets also read and append CSV (`sheet read --csv`, `sheet append --csv <file|->`, since 2026-11-13 on both accounts, a round trip with quoted commas, quotes and line breaks); a CSV file becomes a new spreadsheet with `doc import`.
- Sheets also set borders (`style --border all|outer|none`, `--border-color`; since 2026-11-13 on both accounts, checked in the web app and the .xlsx export): the style action takes `borderTop` / `borderRight` / `borderBottom` / `borderLeft` one side at a time, which leaves the cells' other formatting alone. (The web app's own border action, 74, rewrites whole style tuples instead.)
- Docs, done on both accounts: `larkx-cli doc append/write` and the library's `DocEditor` append Markdown to a docx or replace its body. Commits go to `POST /space/api/docx/blocks/user_change` with json0-style ops per block (new block `oi`, parent `children` `li`/`ld`); the op shapes were read from the docx editor's code, not observed, and checked by round-tripping Markdown through the server. Details at the top of `src/domains/doc-edit.ts`. Since 2026-12-28 `doc write` inserts the new body and removes the old one in a single commit (with images, the old body goes in the commit that sets their tokens); this has only been run against a fake server so far, not on the test accounts.
- Docs also replace text in place (`larkx-cli doc replace`): a block's text op swaps the whole attributed text, keeping each character's attributes; multi-line texts follow the Etherpad newline rule the server checks.
- Docs history, done on both accounts (2026-11-11): `larkx-cli doc history/history-fetch/revert` and the library's `DocHistory` list a docx's history records, read the document as of one, and restore it. The APIs were read off the web app's history panel in the headless browser on the Feishu account and replayed over HTTP; details at the top of `src/domains/doc-history.ts`.
- Docs attachments, done on both accounts (2026-11-11): `larkx-cli doc attach` and `DocEditor.attach`. The block shapes (a `view` block with `view_type: "Preview"` holding a `file` block) were read off the web app inserting a file in the headless browser on the Feishu account; the attachment previews in the web app.
- Comments on a piece of a docx's text, done on both accounts (2026-11-11): `larkx-cli doc comment --quote` and `DocComments.add(ref, text, {quote})` add the comment anchored to the block, then mark the text with a `comment-id-<id>` attribute (read off the web app's traffic on the Feishu account; the web app shows the highlight and the thread). Deleting the comment needs no change to the text: the web app stops highlighting it. Details at the top of `src/domains/doc-comments.ts`.
- Tables and images in docs are written since 2026-11-11 (an image block is created first, then the file uploaded mounted on it, then its token set).
- Caution: observing the web apps in a headless browser with the Feishu test account's cookies got that session revoked by the server; the account had to log in again.

### v0.7: Mail + Approval

- Mail: list mail, read messages and threads, search, send, reply, forward, drafts, folders and labels, move and mark, trash, inbox rules, signatures and templates, share to a chat, `mail watch` to listen for new mail (whether it can reuse long-lived connection pushes is to be confirmed).
- Approval: my pending and completed items, instance details, approval definitions I can start, start, approve, reject, transfer, add approvers, return, CC, remind, withdraw.

**Status (2026-11-10, blocked).** Mail: neither test account has a mailbox (`mails.ListConnectedEmailAccountsRequest` and `mails.GetTenantDomainsRequest` return nothing), so there is nothing to read or send. Approval: unavailable on the Lark test tenant; on Feishu, the admin console (`www.feishu.cn/approval/admin/`, APIs under `/approval/admin/api/`) and the analytics app (`/approval/web/`, `/approval/web/api/...`: instance admin queries, delegation, efficiency reports) open, but the user-facing approval center (pending tasks, approve / reject, starting an instance) lives in the client's embedded mini-app, whose entry and APIs have not been found yet. Looked again on 2026-11-13: the approval center is the Feishu mini-app `cli_9cb844403dbb9108` (pages such as `pc/pages/requested/index`), which the admin console opens through `client/mini_program/open`; the `/approval/` paths on the tenant domain answer 502, and on `www.feishu.cn` only `/approval/admin/` and `/approval/web/` open, whose code holds only the admins' instance management APIs (`instance/queryList`, `adminOperate`, `adminTransfer` ..., acting on other people's approvals). The gateway has no request for fetching a mini-app's package or logging into it, and the web login session gives no mini-app session.

### v0.8: Meeting records, Minutes, meeting notes, OKR, Attendance

- Meetings: search meeting records, meeting details, list of ongoing meetings, meeting notes and transcripts (text), find Minutes by meeting or event.
- Minutes: search, details (summary, to-dos, chapters, transcript, keywords), rename, replace speakers, replace words, edit the summary, create/update/delete to-dos, request access.
- OKR: cycle list and details, create, update, delete, reorder, weights, and alignment for objectives and key results, progress records, comments, metrics.
- Attendance: my clock-in records.

**Status (2026-11-11, blocked by missing data).** Minutes' web APIs live under `/minutes/api` (`GET space/list` with `size` and `space_name`, `GET search` with `query`, then per minute `base_info_v2`, `subtitles_v2`, `summaries_v2` keyed by `objectToken`); list and search answer code 0 on the Lark test account, but neither test account has any minutes, and making one means uploading audio or video (out of scope), so the detail shapes cannot be checked and nothing was built. OKRs are visible to the whole organization by default, so creating a test OKR would show up for others; no OKR data to read either. Attendance is Feishu-only on the test tenants (404 on Lark), so it is skipped under the "both platforms" rule.

**Update (2026-12-23).** `larkx-cli minutes fetch` and the library's `Minutes` read a minute's transcript (`base_info_v2` and `subtitles_v2`, keyed by `object_token`), tested on a meeting shared with the Lark account. The rest of Minutes is still open.

### v0.9: Slides, Whiteboard, Mindnotes, Miaoda

- Slides: create, read, add/delete/replace pages, history, media. Editing likewise depends on v0.6's findings on the collaborative-editing channel.
- Whiteboard: export as image, read nodes, update.
- Mindnotes: read, create nodes.
- Miaoda: first confirm the authentication method from v0.3's availability table. Scope is limited to app list and details, creation, HTML publishing and share links, cloud generation sessions, logs and metrics, environment variables, collaborators and roles, app database and files, automations. Developer-facing parts such as git credentials and OpenAPI keys are out.

**Status (2026-11-11, slides, mindnotes and whiteboards done).** Slides, done on both accounts: `doc import <file.pptx>` makes a deck, `doc fetch` lists each slide's text (`slide/pages/client_vars`, the same block map as docx), and `doc slide-cp` / `slide-rm` / `replace` copy, remove and edit pages (library `SlidesEditor`, over `slide/blocks/user_change` like docx; details at the top of `src/domains/slides.ts`). A new page is a copy of an existing one rather than a blank one from a layout, whose placeholder shapes would have to be rebuilt field by field. Whiteboards, read on both accounts: `doc fetch` shows a docx's whiteboard blocks as `[画板](token)` and `doc whiteboard <token>` lists the nodes (`GET whiteboard/block`). Whiteboards are also edited (since 2026-11-11, both accounts, checked in the web app): `doc whiteboard-add/text/move/rm` and the library's `WhiteboardEditor` add rectangles with text, change text, move or resize and remove nodes. The engine sends these only over the docs WebSocket (`ccm-frontier`, path `/api/whiteboard/user_change`), so the library opens one per call; its access key is an md5 over the frontier config embedded in the Drive home page (details at the top of `src/domains/whiteboard.ts`). The server's PDF export (`whiteboard/block/export`, type 2) returned an empty page, while a board's image comes from the server's preview (`doc whiteboard-image`, the picture a docx shows for the board). Mindnotes, done on both accounts: `doc import <file.mm>` makes one from a FreeMind file (the root topic is dropped and its subtopics become the top level; the title is the import name), `doc fetch` reads one as a Markdown outline (`mindnote/v2/client_vars`), and `doc append` adds a Markdown outline as topics, at the end or `--under` a topic (library `MindnoteEditor`; `POST mindnote/v2/user_changes` with json0 ops on the topic tree, read off the web app on the Feishu account, details at the top of `src/domains/mindnote.ts`). They do not export (`mm` and `png` answer "extension mismatch"). Miaoda has no entry on Lark (international), so it is skipped.

## On hold

Everything that can be done while touching only my own things is done. The items below are held up by test conditions or scope rules; you start them again when those change.

| Item | Version | Held up by | What would unblock it |
|---|---|---|---|
| Mail | v0.7 | Neither test account has a mailbox | A mailbox on a test account |
| Approval | v0.7 | Unavailable on the Lark tenant; on Feishu the approval center is a client mini-app whose session the web login does not give | A way to fetch and log into the mini-app, or the official OpenAPI (needs an app) |
| Minutes (other than transcripts), meeting records and notes | v0.8 | No minutes on the test accounts; making one means uploading audio or video (out of scope) | Minutes to read (e.g. a recorded meeting with only myself) |
| OKR | v0.8 | A test OKR is visible to the whole organization by default; no OKR to read | Agreement to create OKRs on a test tenant, or an OKR to read |
| Attendance, meeting notes on events, Miaoda | v0.8 / v0.5 / v0.9 | Feishu only, against the "both platforms" rule | Relaxing that rule |
| Meeting rooms | v0.5 | Neither test tenant has rooms set up | Rooms on a tenant |
| Suggested times | v0.5 | The server answers busy or free for a whole range, no busy intervals | An API that returns busy intervals |
| Attendees and RSVP, task list members, collaborators and space members; live tests of `group admin` / `group requests` | v0.5 / v0.3 / v0.4 / v0.2 | They involve other people | A cooperating test account |
| Creating wiki spaces | v0.4 | Creating over HTTP answers 920004103; the web app's own request cannot be captured | Capturing the web app's request |
| Base server-side filters and search | v0.6 | Only for large on-demand tables; the test tenants' row caps cannot make one | An on-demand table to test on |
| Pin position (`shortcut`) | v0.2 | What `position` does can only be seen by writing on a real account, which reorders existing pins | Agreement to reorder pins on a test account |
| Mindnote export | v0.9 | The server answers extension mismatch for both `mm` and `png` | Finding the request the web app exports with |

## Risks

- **Incomplete login session coverage**: some web apps may need secondary ticket exchange or a separate login; until v0.3's availability table is out, the scope of everything from v0.4 on is provisional.
- **Collaborative-editing channel**: determines how far the editing capabilities of v0.6 and v0.9 can go.
- **Maintenance surface**: web APIs can change at any time and are undocumented. Mitigations: module header comments record the API source and test date; passthrough commands as a fallback; the protocol pipeline can be rerun.
- **Risk control**: heavy use of write APIs from a personal account risks triggering risk control. Batch operations must be throttled; real-world tests of write operations happen only on self-created test resources.
- **Compatibility with the fork**: new features are all new commands; only v0.2 adds arguments to the fork's existing `send` and `history`, with default behavior unchanged, recorded in `docs/compat.md`.
