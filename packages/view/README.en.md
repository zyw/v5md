# @v5md/view

English | [简体中文](README.md)

Renders `@v5md/core` Markdown into an editable page. Give `Editor` a host element and it turns it into a `contenteditable` editor with a built-in toolbar, outline, and document area.

```ts
import { Editor } from '@v5md/view'
import '@v5md/view/theme.css'

const editor = new Editor({
  element: document.querySelector('#editor')!,
  value: '# Title\n\nBody',
  placeholder: 'Start writing…',
  onChange(markdown) {
    // full Markdown string
  },
  onUploadImage(file) {
    return URL.createObjectURL(file)
  },
})
```

Import `@v5md/view/theme.css` separately in your app; without it you get structure without styling.

## Options

| Option | Description |
| --- | --- |
| `element` | Required host element |
| `value` | Initial Markdown string (defaults to `''`) |
| `placeholder` | Empty document hint; falls back to `locale` default when omitted |
| `locale` | Built-in UI language: `'zh-CN'` (default) or `'en'`; also via `setLocale()` / `getLocale()`. Covers toolbar, slash menu, find bar, outline, table bar, block menu, etc. |
| `theme` | Visual theme (defaults to `paper`); built-ins: `github` / `nord` / `tokyo-night` / `catppuccin` / `one-dark` / `dracula` / `solarized-light` / `solarized-dark` / `catppuccin-latte` / `rose-pine-dawn`, or any custom id with matching CSS. Also via `setTheme()` / `getTheme()` |
| `toolbar` | Show toolbar (default `true`) |
| `outline` | Show outline (default `true`) |
| `lineNumbers` | Show line numbers in source mode (default `true`) |
| `editable` | Editable state (default `true`); `false` enters read-only preview where task checkboxes remain toggleable |
| `onChange` | Called with full Markdown on document changes |
| `onUploadImage` | Called on image pick or paste; returns image URL or `Promise<string>` |
| `onPickImage` | Intercepts toolbar image button; return `false` to fall back to system file picker |
| `onFindRequest` | Intercepts Mod+F / Mod+H with `{ kind: 'find' \| 'replace' }`; opens built-in find bar when omitted |
| `plugins` | Plugin array (see Plugins below) |

`onUploadImage` can return a string or `Promise<string>`, written as `![filename](url)`. `onPickImage` lets the host open a custom picker and call `insertImageUrl`.

Read-only preview disables text editing while keeping task checkboxes clickable (which updates Markdown and triggers `onChange`).

## Methods

| Method | Description |
| --- | --- |
| `getMarkdown()` / `setMarkdown(markdown)` | Get or replace the full document (`setMarkdown` resets history) |
| `focus()` / `focusAt(offset)` | Focus editor or place caret at offset and scroll into view |
| `getOutline()` | Current heading outline |
| `undo()` / `redo()` | Undo / redo |
| `format(command)` | Block formatting command (`FormatCommand` from `@v5md/core`) |
| `toggleBold` / `toggleItalic` / `toggleCode` / `toggleStrikethrough` / `toggleHighlight` / `toggleUnderline` | Inline formats |
| `insertImageFile(file)` | Upload via `onUploadImage` and insert image |
| `insertImageUrl(url, alt?)` | Insert `![alt](url)` at caret |
| `openFind()` / `findNext` / `replaceNext` / `replaceAll` | Find and replace |
| `isSourceMode` / `setSourceMode` / `toggleSourceMode` | Full-document source mode |
| `isLineNumbersVisible` / `setLineNumbersVisible` | Toggle source-mode line numbers |
| `setEditable(enabled)` | Switch between editable and read-only preview |
| `getTheme()` / `setTheme(theme)` | Read or switch theme (`data-theme` on root element) |
| `setPlaceholder(placeholder)` | Update empty placeholder |
| `isToolbarVisible` / `setToolbarVisible` | Toggle toolbar visibility |
| `isOutlineVisible` / `setOutlineVisible` | Toggle outline visibility |
| `isToolbarSticky` / `setToolbarSticky` | Pin toolbar while scrolling (default `false`) |
| `isOutlineSticky` / `setOutlineSticky` | Pin outline while scrolling (default `true`) |
| `getWechatHtml(options?)` | Generate WeChat-ready inline-styled HTML (`options.baseUrl` resolves relative image URLs) |
| `copyForWechat()` | Generate WeChat HTML and copy as rich text; returns boolean |
| `getHostElement()` / `getContentElement()` | Root host / document content element |
| `getPluginState()` | Snapshot state for plugins |
| `insertText` / `replaceSelection` / `wrapSelection` | Controlled edits for plugins |
| `use()` / `getPlugin()` / `runCommand()` | Install plugins, access API, run commands |
| `destroy()` | Remove listeners and clean up DOM |

## Plugins

Plugins can contribute toolbar buttons, slash items, commands, block renderers, or pure external APIs without UI.

```ts
import type { V5mdPlugin } from '@v5md/view'

const exportPlugin: V5mdPlugin<{ exportMarkdown(): string }> = {
  name: 'export',
  api: ({ editor }) => ({
    exportMarkdown: () => editor.getMarkdown(),
  }),
}

const calloutPlugin: V5mdPlugin = {
  name: 'callout',
  commands: {
    'callout.note': {
      run({ wrapSelection, state }) {
        if (!state.editable) return
        wrapSelection('> [!NOTE]\n> ', '\n')
      },
    },
  },
  toolbar: [
    {
      command: 'callout.note',
      label: 'Note',
      icon: '<svg viewBox="0 0 24 24"></svg>',
      group: 'insert',
      order: 40,
    },
  ],
}

const editor = new Editor({
  element,
  plugins: [exportPlugin, calloutPlugin],
})

const exportTools = editor.getPlugin<{ exportMarkdown(): string }>('export')!
exportTools.api.exportMarkdown()
```

Runtime install and dispose:

```ts
const handle = editor.use(calloutPlugin)
await handle.ready
handle.dispose()
```

Plugin fields:

| Field | Description |
| --- | --- |
| `name` | Unique plugin name (installing another instance with the same name throws) |
| `apiVersion` | Plugin API version (currently `1`) |
| `requires` | Required plugin dependencies |
| `toolbar` | Optional toolbar button definitions |
| `commands` | Optional command map keyed by command id |
| `api` | Optional external API factory |
| `setup` | Post-install hook; may return a cleanup function |
| `destroy` | Teardown hook |

Invoke registered commands externally:

```ts
await editor.runCommand('callout.note')
```

Plugin buttons sort alongside built-in buttons; using a built-in `group` inserts into that section, and new groups append after built-in groups. Overflow buttons collapse into the "More" menu automatically. `use()` and `dispose()` update buttons incrementally without rebuilding the toolbar or editor. Built-in buttons/commands live in `packages/view/src/chrome/builtins.ts` and share the `runCommand` dispatcher; built-in command ids cannot be overridden.

## Copy for WeChat

The rightmost "Copy for WeChat" toolbar button and `Editor#copyForWechat()` share the same pipeline:

1. Parse the current Markdown with `parse`;
2. Generate inline-styled HTML with no `class`, `id`, or `theme.css` dependency;
3. Copy via `execCommand('copy')` writing both `text/html` and `text/plain` (falling back to the Clipboard API). Putting HTML in `text/plain` supports WeChat editors that only read plain text.

Normal copy and WeChat copy are separate paths:

- Selecting in WYSIWYG mode (`Ctrl/Cmd+C`) copies rendered content without `**` / `##` syntax markers;
- Selecting in source mode copies the raw Markdown text;
- WeChat formatting is triggered only via the toolbar button or `Editor#copyForWechat()`.

Direct usage:

```ts
const html = editor.getWechatHtml({ baseUrl: 'https://example.com/notes/' })
const copied = await editor.copyForWechat()
```

`copyRichText(html, text)` can also be used standalone.

Supported formats: paragraphs, H1–H6, blockquotes, ordered/unordered/task lists, bold, italic, underline, strikethrough, highlight, inline code, links, images (with alt text), syntax-highlighted code blocks, tables (alignment and zebra rows), and horizontal rules.

WeChat platform caveats:

- Math and Mermaid blocks stay as source code blocks because WeChat strips KaTeX and SVG styles;
- Images are resolved to absolute URLs when possible, though external URLs blocked by WeChat may still require re-upload;
- WeChat only keeps clickable links for whitelisted domains.

## DOM Structure

`.v5md` is a wrapping flex container with children:

- `.v5-toolbar`: full-width toolbar with grouped buttons collapsing into a "More" menu when narrow
- `.v5-outline`: `position: sticky` outline pinned during scroll
- `.v5-doc`: document body (all renders update only this container)

The find bar inserts at the top of `.v5md` when open. Focusing a table positions `.v5-tablebar` nearby for row/column/alignment/delete operations.

Source mode replaces the body with `.v5-source-doc`: each logical line is a `.v5-source-line` with an absolutely positioned `.v5-source-number` gutter so wrapped lines stay aligned to the text column. Inline tokens carry `data-start` / `data-end` so selections map to the exact Markdown offsets, sharing caret, find/replace, and undo logic with WYSIWYG mode. Syntax classes use `v5-md-*`, and fenced code blocks use lowlight `hljs-*` classes.

Syntax markers (`#`, `**`, fences) appear only when the caret enters that block or inline span. Unfocused images render centered previews with optional alt captions. H1/H2 headings include bottom dividers, and tables alternate row backgrounds.

Math renders with KaTeX and Mermaid fences render diagrams on blur; clicking either enters source editing.

## Style Isolation

`theme.css` is designed for direct host inclusion with two isolation layers:

- **Selector prefix**: Every rule except `::highlight(v5-find)` starts with `.v5md`, scoping styles inside the editor root; body rules use `.v5md .v5-doc` to out-specify typical host `.prose h1` / `.article p` rules.
- **Class prefix**: Editor classes start with `v5` (`.v5-doc`, `.v5-toolbar`, `.v5-active`, `.v5-marker`, etc.) so host `.is-active` or `.md-marker` rules never collide.
- **Square outer shell**: Outer edges avoid border-radius so host containers can clip cleanly with `overflow: hidden`, while inner buttons, menus, and code blocks retain rounded corners.

Typography properties (color, font family, size, line height, alignment) are set explicitly on content elements rather than relying solely on inheritance, protecting against host resets on `p`, `h1`, `li`, `pre`, and `code`.

Override theme rules starting with `.v5md`:

```css
.v5md .v5-doc h1 { color: #111; }
.v5md .v5-doc p { color: #333; }
.v5md .v5-toolbar { background: #fafafa; }
```

Two exceptions cannot be prefixed:

- `::highlight(v5-find)` for find-match highlights;
- Third-party classes from lowlight (`hljs-*`), KaTeX (`katex`), and Mermaid SVGs.

## Shortcuts

`Mod` is `⌘` on macOS and `Ctrl` elsewhere.

| Shortcut | Action |
| --- | --- |
| Mod+B / I / U | Bold, italic, underline |
| Mod+` | Inline code |
| Mod+~ or Mod+Shift+X | Strikethrough |
| Mod+= or Mod+Shift+H | Highlight |
| Mod+K | Link |
| Mod+Shift+K / T | Code block, table |
| Mod+Shift+[ / ] | Ordered, unordered list |
| Mod+Shift+O / Q | Task list, blockquote |
| Mod+1 / 2 / 3 | Heading 1, 2, 3 |
| Mod+Z / Shift+Z / Y | Undo, redo |
| Mod+F | Find |
| Mod+Shift+S | Source mode |
| Tab / Shift+Tab | Next/prev table cell, or indent/outdent |

## Standalone Toolbar & Outline

`createToolbar(onCommand, onImage)` and `createOutline(onJump)` can be mounted independently of `Editor` (`Editor` creates and manages them by default). `htmlToMarkdown` converts pasted HTML into Markdown.
