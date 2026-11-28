# @v5md/react

English | [简体中文](README.md)

React wrapper for `@v5md/view`. Exports `V5Editor`, controlled via `value` and `onChange`.

Peer dependencies: `react` and `react-dom` (18 or 19). Import styles separately from `@v5md/view/theme.css`; this package does not bundle theme CSS.

## Usage

```tsx
import { useState } from 'react'
import type { Editor } from '@v5md/view'
import { V5Editor } from '@v5md/react'
import '@v5md/view/theme.css'

export function Page() {
  const [markdown, setMarkdown] = useState('# Title\n')
  const [editor, setEditor] = useState<Editor | null>(null)

  return (
    <V5Editor
      value={markdown}
      onChange={setMarkdown}
      placeholder="Start writing…"
      onReady={setEditor}
      onUploadImage={(file) => URL.createObjectURL(file)}
    />
  )
}
```

## Props

| Prop | Description |
| --- | --- |
| `value` | Full Markdown string |
| `onChange` | Called with updated Markdown on edits |
| `placeholder` | Empty document hint; synced on change |
| `theme` | Visual theme (defaults to `paper`); built-ins: `github` / `nord` / `tokyo-night` / `catppuccin` / `one-dark` / `dracula` / `solarized-light` / `solarized-dark` / `catppuccin-latte` / `rose-pine-dawn`, or any custom id with matching CSS; synced via `setTheme` |
| `className` | Extra class added to the `v5md-host` root element |
| `editable` | Editable state (default `true`); `false` enters read-only preview where task checkboxes remain clickable |
| `plugins` | Plugin array passed to `Editor` on mount |
| `onUploadImage` | `(file: File) => string \| Promise<string>` |
| `onPickImage` | Intercepts toolbar image button; return `false` to keep system file picker |
| `onFindRequest` | `(request: { kind: 'find' \| 'replace' }) => void`; opens built-in find bar when omitted |
| `onReady` | Receives the mounted `Editor` instance |

The editor is created once on mount. Updating `value` externally calls `setMarkdown`. Updates to `onChange`, `onUploadImage`, `onPickImage`, `onFindRequest`, and `onReady` never recreate the editor; `editable`, `placeholder`, `locale`, and `theme` sync directly to the instance.

`plugins` is read only on mount. To install plugins at runtime, obtain the instance from `onReady` and call `editor.use(plugin)`, then `handle.dispose()` to uninstall.

The instance from `onReady` exposes `undo`, `redo`, `openFind`, `setSourceMode`, `setToolbarVisible`, `setOutlineVisible`, `copyForWechat`, `use`, and `runCommand`. Toolbar and outline are shown by default. Unmounting calls `editor.destroy()`.

## Build

```bash
npm run build -w @v5md/react
```
