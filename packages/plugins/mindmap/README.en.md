# @v5md/plugin-mindmap

English | [简体中文](README.md)

Renders ` ```mindmap ` fenced blocks as [Markmap](https://markmap.js.org/) mindmaps. The fence body is a Markdown outline (headings or nested lists).

## Install

```bash
npm install @v5md/plugin-mindmap
```

## Usage

```ts
import { createMindmapPlugin, type MindmapApi } from '@v5md/plugin-mindmap'

const editor = new Editor({
  element,
  plugins: [createMindmapPlugin()],
})

// Toolbar "Mindmap", slash "/Mindmap", or command
await editor.runCommand('mindmap.insert')

const api = editor.getPlugin<MindmapApi>('mindmap')!.api
api.insertTemplate('# Topic\n## Branch')
```

Markdown example:

````md
```mindmap
# Central Topic
## Branch A
### Detail
## Branch B
```
````

## Options

| Option | Description |
| --- | --- |
| `name` | Plugin name (defaults to `mindmap`) |
| `lang` | Matched fence language(s), defaults to `mindmap`; e.g. `['mindmap', 'markmap']` |
| `height` | Preview height in px (defaults to `360`) |
| `toolbar` | Show toolbar insert button (defaults to `true`) |
| `locale` | UI language: `'zh-CN'` (default) or `'en'`; affects labels, status text, and default template |
| `template` | Default outline for `mindmap.insert` |
| `markmapOptions` | Options forwarded to `Markmap.create` |
| `loadMarkmap` | Custom loader (for testing or custom builds) |

## Behavior

- Inactive: renders mindmap preview; active: edits Markdown outline source.
- Source updates trigger `hydrate` / `update` / `destroy` via the block-rendering protocol.
- Registers the "Mindmap" slash-menu item.
- Markmap is loaded dynamically via `import('@markmap/parse')` / `import('@markmap/view')` and never bundled into `@v5md/view`.

Without this plugin installed, `mindmap` fences render as syntax-highlighted code blocks.
