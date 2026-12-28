# Sheets and Base

Prefix every command with `larkx-cli`. `<sheet>` and `<base>` are a link (wiki links included) or a token.
Quote links: they contain `?` and `&`.

## Sheets

`--tab <name>` picks a tab by name, the first one by default.

Reads:

```bash
larkx-cli sheet tabs '<sheet link>'                                  # id, name, size
larkx-cli sheet read '<sheet link>' --tab 数据 --range A1:C10 --json  # or --csv; default is tab-separated
```

`--json` prints an array of rows. A formula shows its stored result, or `=formula` when the server has none
yet: formulas entered in the web app or with `write` are computed when someone opens the sheet.

Writes (confirm the sheet, tab, range and new values):

| Goal | Command |
|---|---|
| Set cells | `sheet write <sheet> A1=名称 B1=12 'C1==SUM(A2:A9)'`; an empty value (`A1=`) clears the cell |
| Add rows at the end | `sheet append <sheet> 'a,b,c' 'd,e,f'` (`--sep`), or `--csv <file>` |
| Replace text | `sheet replace <sheet> <find> <replacement>`: every match in the tab, except formulas |
| Format | `sheet style <sheet> A1:C1 --bold on --background '#ffee00'` (`--format`, `--align`, `--border`, …) |
| Merge or split | `sheet merge <sheet> A3:B4`, keeps only the top-left value; `--undo` splits |
| Insert | `sheet insert-rows <sheet> <row>`, `sheet insert-cols <sheet> <column>` (`--count`), `sheet tab-add <sheet> <name>` |
| **Delete** | `sheet delete-rows <sheet> <row>`, `sheet delete-cols <sheet> <column>` (`--count`), `sheet tab-rm <sheet> <name>` |

`write` overwrites without asking, so read the range first and show the old and new values. Rows count from
1, columns are letters.

## Base

`--table <tbl…>` picks a table by id; otherwise the one in the link's `?table=`, or the first.

Reads:

```bash
larkx-cli base tables '<base link>'
larkx-cli base fields '<base link>' --table <table_id>
larkx-cli base views '<base link>'
larkx-cli base records '<base link>' --where '状态=进行中;负责人=同事甲' --limit 50 --json
```

`--where` matches exact values and all conditions must hold; `--search <text>` finds text in any field;
`--view <id or name>` uses a view's order and filter. `--limit` defaults to 100, so raise it before counting
or summing. In JSON, each record is `{id, fields}` with values by field name.

Writes (confirm the table, record and values; run `base fields` first for the exact field names):

| Goal | Command |
|---|---|
| Add a record | `base add <base> 名称=方案 状态=进行中 截止='2026-11-20 18:30'` |
| Change a record | `base set <base> <record_id> 状态=完成`; an empty value (`状态=`) clears it |
| Attach files | `base attach <base> <record_id> <field> <path...>` |
| Add a field | `base field-add <base> <name> --type <type>`; options for links, formulas and lookups are in `-h` |
| Add a table or view | `base table-add <base> <name>`, `base view-add <base> <name> --type <type>` |
| Set up a view | `base view-sort`, `base view-group`, `base view-filter` with `<base>` and fields or conditions, `--view`; **without any, they clear the setting** |
| **Delete** | `base rm <base> <record_id...>`, `base field-rm <base> <field>` (with its data), `base view-rm <base> <view>`, `base table-rm <base> <table_id>` |

- Select fields take option names, multi-select ones comma-separated. An unknown option name **creates a new
  option**, so copy names from `base fields`.
- Person fields take user ids, link fields record ids, checkboxes `true` or `false`.
- View changes apply to everyone who uses the view.
