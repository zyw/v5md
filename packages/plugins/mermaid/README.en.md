# @v5md/plugin-mermaid

English | [简体中文](README.md)

Renders ` ```mermaid ` fenced blocks as [Mermaid](https://mermaid.js.org/) diagrams. Extracted from `@v5md/view`, so install this plugin separately when Mermaid rendering is needed.

## Install

```bash
npm install @v5md/plugin-mermaid
```

## Usage

```ts
import { createMermaidPlugin, type MermaidApi } from '@v5md/plugin-mermaid'

const editor = new Editor({
  element,
  plugins: [createMermaidPlugin()],
})

await editor.runCommand('mermaid.insert')
// or type /Flowchart

const api = editor.getPlugin<MermaidApi>('mermaid')!.api
api.insertTemplate('graph TD;A-->B')
```

## Options

| Option | Description |
| --- | --- |
| `name` | Plugin name (defaults to `mermaid`) |
| `lang` | Matched fence language (defaults to `mermaid`) |
| `toolbar` | Show toolbar insert button (defaults to `true`) |
| `locale` | UI language: `'zh-CN'` (default) or `'en'`; affects toolbar/slash labels and rendering status |
| `template` | Default diagram source for `mermaid.insert` |
| `loadMermaid` | Custom loader (for testing) |

Without this plugin installed, `mermaid` fences render as syntax-highlighted code blocks.
