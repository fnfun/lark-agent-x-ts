# Docs, Drive, Wiki and Minutes

Prefix every command with `larkx-cli`. Quote links: they contain `?` and `&`.

## Contents

- [Links and tokens](#links-and-tokens)
- [Reads](#reads)
- [Writes](#writes)
- [Deletions and sharing](#deletions-and-sharing)
- [Whiteboards](#whiteboards)

## Links and tokens

Prefer passing the document's link; its type is read from it, and wiki links are resolved. With a bare
token, the type defaults to docx; give `--type sheet|base|mindnote|slides|file` where the command has it.

| Token | From | Taken by |
|---|---|---|
| Node token | first column of `doc ls` and `doc trash`, `token=` when creating | `doc rm`, `doc mv`, `doc restore`, `--folder`, `--to` |
| obj_token | first column of `doc search`, `obj_token=` when creating | commands that take a document |
| wiki_token | first column of `wiki ls`, wiki links | `wiki` commands |
| file_token | file links, `file_token=` from `doc upload` | `doc download`, `doc cat`, `doc diff`, `doc upload --replace` |

A node token in place of an obj_token, or the other way round, fails or finds nothing.

## Reads

| Goal | Command |
|---|---|
| Search titles and content | `doc search <keyword>` (`--limit`, `--json`) |
| List My Space or a folder | `doc ls [folder]` |
| Read a docx, mindnote or slides | `doc fetch <doc>`: Markdown, `--json` adds the title and token |
| Read an uploaded text or Markdown file | `doc cat <file>` |
| Compare it with a local file | `doc diff <file> <local>`: `diff -u` format, exit 1 when they differ |
| Save an uploaded file | `doc download <file> -o <path>` |
| Save an online document as a file | `doc export <doc> --format <format> -o <path>`: docx → docx, pdf, md; sheet → xlsx |
| Comments | `doc comments <doc>` (`--json`) |
| Older versions of a docx | `doc history <doc>`, then `doc history-fetch <doc> <version>` |
| Who has access | `doc sharing <doc>` |
| Trash | `doc trash` |
| Wiki spaces, pages, one page | `wiki spaces`, `wiki ls <space_id> [parent]`, `wiki get <node>` |
| Meeting transcript | `minutes fetch <minutes link>` (`--json`) |

- `doc fetch` does not read sheets or Base; use the `sheet` and `base` commands
  ([sheets-base.md](sheets-base.md)).
- Read a wiki page with `doc fetch <wiki link>`.
- `download` and `export` overwrite an existing local file of that name without asking.
- When `minutes fetch` prints `注意: 妙记所有者没有开放导出`, the owner has not allowed exporting: summarize,
  do not reproduce the transcript.

## Writes

Confirm the account, the document's title and link, and the change. Other people may be reading or editing
the document.

| Goal | Command |
|---|---|
| New empty document or folder | `doc create <name>` (`--type docx\|sheet\|base\|mindnote\|folder`, `--folder`) |
| New document from a local file | `doc import <path>` (`--name`, `--folder`): Markdown, text, Word → docx; Excel, CSV → sheet; `.mm` → mindnote; `.pptx` → slides |
| Add at the end | `doc append <doc> --file part.md`; for a mindnote, a Markdown outline, `--under <topic>` to place it |
| Replace the whole body of a docx | `doc write <doc> --file new.md` (the title stays) |
| Replace some text | `doc replace <doc> <find> <replacement>`: **every** occurrence, keeps formatting; docx, or slides with `--page` |
| Attach local files to a docx | `doc attach <doc> <path...>` |
| Restore an older version of a docx | `doc revert <doc> <version>` |
| Rename, move, copy | `doc rename <doc> <name>`, `doc mv <node_token...> --to <folder>`, `doc cp <doc>` |
| Upload a file, or a new version of one | `doc upload <path>` (`--folder`, `--name`), `doc upload <path> --replace <file>` |
| Restore from the trash | `doc restore <node_token...>` |
| Comment | `doc comment <doc> <text>` (`--quote <text>` for a passage of a docx), `doc reply <doc> <comment_id> <text>`, `doc resolve <doc> <comment_id>` (`--reopen`) |
| Copy a slide | `doc slide-cp <deck> <page>` (`--at`) |
| Wiki pages | `wiki create <space_id> <title>` (`--parent`, `--type`), `wiki rename <node> <title>`, `wiki mv <node> <parent>` (with its subpages), `wiki cp <node>` (without them) |

- `doc write` replaces everything below the title, including content Markdown cannot express. Prefer
  `append` or `replace`. When it has to be `write`, save the current text first with
  `larkx-cli doc fetch '<link>' > backup.md`, and mention that `doc history` and `doc revert` can bring the
  old version back.
- If `doc write` fails midway, the error says what the document now holds. Read it back with `doc fetch`
  before trying again.
- `write` and `attach` take only a docx, `append` a docx or a mindnote. A link to anything else, including a
  wiki link to it, is refused before anything is written. The type of a bare token is not checked.
- `append` and `write` wait for standard input when given neither text nor `--file`. Use `--file`.
- Image paths in Markdown are relative to the `--file`; each image must be on a line of its own.
- After a write, check the result with `doc fetch`. `doc history` shows recent edits only some minutes later.

## Deletions and sharing

Confirm first, naming exactly what will be affected.

| Command | Effect |
|---|---|
| `doc rm <node_token...>` | To the trash; `doc trash` shows how long it is kept |
| `doc comment-rm <doc> <comment_id>` | Deletes the comment with its replies |
| `doc slide-rm <deck> <page...>` | Deletes slides |
| `wiki rm <node>` | Deletes the page **and all its subpages**, to the space's trash |
| `doc set-link <doc> closed\|tenant-view\|tenant-edit\|anyone-view\|anyone-edit` | Changes who can open the link; the `anyone-*` values include people outside the organization |

## Whiteboards

`doc fetch` shows a docx's whiteboards as `[画板](token)`. Read with `doc whiteboard <token>` (nodes: id,
text, position, size) or `doc whiteboard-image <token> -o board.png`.

Writes: `doc whiteboard-add <token> <text>` (a rectangle; `--x`, `--y`, `--width`, `--height`),
`doc whiteboard-text <token> <node_id> <text>`, `doc whiteboard-move <token> <node_id>` (same options), and
`doc whiteboard-rm <token> <node_id...>`, which deletes nodes.
