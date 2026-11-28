# @v5md/core

English | [简体中文](README.md)

Markdown parsing and editing with no DOM creation and no browser dependencies. `@v5md/view` renders the editor on top of it.

Every edit is a string replacement on the Markdown source: compute `from`, `to`, and the inserted text, record it in history, and let the caller re-`parse`.

## Build

```bash
npm run build -w @v5md/core
```

Outputs live in `dist/` with entry `dist/index.js` and types `dist/index.d.ts`.

## Parsing

`parse(markdown)` uses micromark / mdast to build an `MdNode` tree with `start` and `end` offsets. Enabled extensions:

- GFM strikethrough (`~~`), tables, task lists
- Leading YAML frontmatter
- Inline `$...$` and block `$$...$$` math

Post-parse normalization adds:

- Empty lines as empty paragraphs so the caret can land between blocks
- `<u>...</u>` as `underline`
- `==...==` as `highlight`

`outline(markdown)` returns heading entries `{ depth, text, start }`, where `start` points to the heading text so outline navigation places the caret inside the heading.

`pathAt(tree, offset, docLength)` returns the node path containing the given offset so toolbars can detect bold, headings, lists, and other active formats.

## Editing

`createState(markdown)` returns `{ doc, selection, history }`. Selections use string offsets `{ anchor, head }`.

Common functions:

| Function | Role |
| --- | --- |
| `insertText` / `deleteBackward` / `deleteForward` | Text input and deletion |
| `splitBlock` / `insertSoftBreak` | Paragraph splits and soft line breaks |
| `toggleMark` | `**`, `*`, `` ` ``, `~~`, `==` |
| `toggleUnderline` | `<u>` |
| `formatBlock` | Block commands (`FormatCommand` below) |
| `editTable` | Insert/delete rows & columns, alignment, delete table |
| `moveTableCaret` | Tab navigation across table cells |
| `toggleTask` | Toggle task list checkboxes |
| `findMatch` / `replaceAllText` | Find and replace all |
| `indent` / `outdent` | List indentation |
| `undo` / `redo` | History playback |

`FormatCommand`: `code`, `table`, `orderedList`, `bulletList`, `taskList`, `quote`, `heading1`, `heading2`, `heading3`, `rule`, `link`, `math`, `inlineMath`.

Inside code blocks, math blocks, or YAML frontmatter, block commands are no-ops. Inside tables, block commands other than `link` are no-ops. Headings, lists, and blockquotes toggle the line prefix: applying the same command again removes it.

`TableCommand`: `insertRowAbove`, `insertRowBelow`, `deleteRow`, `insertColumnLeft`, `insertColumnRight`, `deleteColumn`, `alignLeft`, `alignCenter`, `alignRight`, `deleteTable`.

## Types

`MdNode.type` includes `paragraph`, `heading`, `blockquote`, `list`, `listItem`, `code`, `thematicBreak`, `strong`, `emphasis`, `inlineCode`, `strikethrough`, `highlight`, `underline`, `link`, `image`, `table`, `tableRow`, `tableCell`, `math`, `inlineMath`, `yaml`, plus `text`, `marker`, `html`, and `hardBreak`.

`marker` nodes represent syntax tokens (`#`, `**`, fences, etc.) with exact source offsets, which the view layer uses to reveal markers only when the caret enters them.
