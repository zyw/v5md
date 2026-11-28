# @v5md/plugin-export

English | [简体中文](README.md)

Export plugin for v5md: Markdown, HTML, PDF, and images. Exposes an external API without adding toolbar buttons.

## Install

```bash
npm install @v5md/plugin-export
```

## Usage

```ts
import { createExportPlugin, type ExportApi } from '@v5md/plugin-export'

const editor = new Editor({
  element,
  plugins: [createExportPlugin({ title: 'My article', locale: 'en' })],
})

// locale: 'zh-CN' | 'en' — affects default document title when title is omitted

const exporter = editor.getPlugin<ExportApi>('export')!

const markdown = exporter.api.exportMarkdown()
const html = await exporter.api.exportHtml()
const png = await exporter.api.exportImage({ type: 'png', scale: 2 })
const pdf = await exporter.api.exportPdf({ format: 'a4', margin: 24 })
```

Or download directly:

```ts
exporter.api.downloadMarkdown('article.md')
await exporter.api.downloadHtml('article.html')
await exporter.api.downloadImage('article.png')
await exporter.api.downloadPdf('article.pdf')
await exporter.api.print()
```

## API

| Method | Description |
| --- | --- |
| `exportMarkdown()` | Returns Markdown string |
| `exportHtmlFragment()` | Returns HTML fragment with inline styles |
| `exportHtml()` | Returns full HTML document (inlines images as data URLs when possible) |
| `exportImage(options?)` | Returns PNG / JPEG `Blob` |
| `exportPdf(options?)` | Returns PDF `Blob` |
| `print()` | Opens browser print dialog ("Save as PDF") |
| `downloadMarkdown(fileName?)` | Downloads Markdown file |
| `downloadHtml(fileName?)` | Downloads HTML file |
| `downloadImage(fileName?, options?)` | Downloads image file |
| `downloadPdf(fileName?, options?)` | Downloads PDF file |

`exportHtml()` captures rendered editor output so KaTeX math and Mermaid SVGs stay rendered instead of reverting to code blocks, snapshots canvas charts (such as ECharts) into images, and fetches images into data URLs (falling back to absolute URLs on CORS failures). `exportHtml()` and `downloadHtml()` are asynchronous. `exportHtmlFragment()` emits inline-styled HTML suitable for WeChat Official Accounts.

PDF and image exports dynamically load `html2canvas` and `jspdf` inside this package. PDF generation slices pages along block boundaries to avoid cutting across list items, charts, or tables. Use `print()` for selectable vector text via browser printing, or override `renderer`:

```ts
createExportPlugin({
  renderer: {
    image: async (element, options) => myImageRenderer(element, options),
    pdf: async (element, options) => myPdfRenderer(element, options),
  },
})
```

`downloadPdf()` produces an image-based PDF (preserving CJK glyphs and charts); use `print()` or a custom `renderer.pdf` when selectable text is required.

## Mobile App WebView Save & Share

In mobile WebViews where `<a download>` does not trigger downloads, pass `onSaveFile` to intercept all `download*` calls with `{ fileName, mimeType, blob, base64 }` (return `false` to fall back to browser download). Under mobile layout, screenshot/PDF `scale` is capped at `2` to avoid WebView canvas limits:

```ts
import { mountBridge } from '@v5md/bridge'
import { createExportPlugin } from '@v5md/plugin-export'

const bridge = mountBridge({ element })
bridge.getEditor().use(
  createExportPlugin({
    locale: 'en',
    onSaveFile: bridge.createExportSaveHandler(),
  }),
)
```
