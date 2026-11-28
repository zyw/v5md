# @v5md/vue

English | [简体中文](README.md)

Vue 3 wrapper for `@v5md/view`. Exports `V5Editor` with `v-model` binding to the Markdown string.

Peer dependency: `vue@^3.4.0`. Import styles separately from `@v5md/view/theme.css`; this package does not bundle theme CSS.

## Usage

```vue
<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import type { Editor } from '@v5md/view'
import { V5Editor } from '@v5md/vue'
import '@v5md/view/theme.css'

const markdown = ref('# Title\n')
const editor = shallowRef<Editor | null>(null)

function onUploadImage(file: File) {
  return URL.createObjectURL(file)
}
</script>

<template>
  <V5Editor
    v-model="markdown"
    placeholder="Start writing…"
    :on-upload-image="onUploadImage"
    :on-ready="(instance) => (editor = instance)"
  />
</template>
```

## Props

| Prop | Description |
| --- | --- |
| `v-model` / `modelValue` | Full Markdown string; updating it externally calls `setMarkdown` |
| `placeholder` | Empty document hint; synced on change |
| `theme` | Visual theme (defaults to `paper`); built-ins: `github` / `nord` / `tokyo-night` / `catppuccin` / `one-dark` / `dracula` / `solarized-light` / `solarized-dark` / `catppuccin-latte` / `rose-pine-dawn`, or any custom id with matching CSS; synced via `setTheme` |
| `editable` | Editable state (default `true`); `false` enters read-only preview where task checkboxes remain clickable |
| `plugins` | Plugin array passed to `Editor` on mount |
| `onUploadImage` | `(file: File) => string \| Promise<string>` |
| `onPickImage` | Intercepts toolbar image button; return `false` to keep system file picker |
| `onFindRequest` | `(request: { kind: 'find' \| 'replace' }) => void`; opens built-in find bar when omitted |
| `onReady` | Receives the mounted `Editor` instance |

The editor is created once on mount. Subsequent changes to `modelValue`, `editable`, `placeholder`, `locale`, `theme`, and callbacks sync directly to the instance without recreating it.

`plugins` is read only on mount. To install plugins at runtime, obtain the instance from `onReady` and call `editor.use(plugin)`, then `handle.dispose()` to uninstall.

The instance from `onReady` exposes `undo`, `redo`, `openFind`, `setSourceMode`, `setToolbarVisible`, `setOutlineVisible`, `copyForWechat`, `use`, `runCommand`, and other `@v5md/view` methods. Toolbar and outline are shown by default.

Unmounting the component calls `editor.destroy()`. The root host element has class `v5md-host` and receives any passed `class` and attributes.

## Build

```bash
npm run build -w @v5md/vue
```
