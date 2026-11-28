# @v5md/plugin-echarts

English | [简体中文](README.md)

Renders ` ```echarts ` fenced code blocks as [ECharts](https://echarts.apache.org/) charts. The fence body must be a **JSON option** object (no JavaScript is executed).

## Install

```bash
npm install @v5md/plugin-echarts
```

## Usage

```ts
import { createEchartsPlugin, type EchartsApi } from '@v5md/plugin-echarts'

const editor = new Editor({
  element,
  plugins: [createEchartsPlugin()],
})

// Toolbar "Chart", slash menu "/Chart", or command
await editor.runCommand('echarts.insert')

const api = editor.getPlugin<EchartsApi>('echarts')!.api
api.insertTemplate({
  xAxis: { type: 'category', data: ['A', 'B'] },
  yAxis: { type: 'value' },
  series: [{ type: 'line', data: [1, 3] }],
})
```

Markdown example:

````md
```echarts
{
  "title": { "text": "Sales" },
  "xAxis": { "type": "category", "data": ["A", "B", "C"] },
  "yAxis": { "type": "value" },
  "series": [{ "type": "bar", "data": [12, 24, 18] }]
}
```
````

## Options

| Option | Description |
| --- | --- |
| `name` | Plugin name (defaults to `echarts`) |
| `lang` | Matched fence language (defaults to `echarts`) |
| `height` | Preview height in px (defaults to `280`) |
| `toolbar` | Show toolbar insert button (defaults to `true`) |
| `locale` | UI language: `'zh-CN'` (default) or `'en'`; affects labels, validation errors, and default option |
| `template` | Default option used by `echarts.insert` |
| `loadEcharts` | Custom loader (for testing or custom builds) |

## Behavior

- Inactive: renders chart preview; active: edits JSON source (same lifecycle as Mermaid).
- Source updates trigger `hydrate` / `update` / `destroy` via the block-rendering protocol.
- Registers the "Chart" slash-menu item.
- `echarts` is loaded dynamically via `import('echarts')` and never bundled into `@v5md/view`.
