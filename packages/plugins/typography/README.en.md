# @v5md/plugin-typography

English | [简体中文](README.md)

Font-size plugin for v5md. Provides an external API only, with no toolbar buttons.

## Install

```bash
npm install @v5md/plugin-typography
```

## Usage

```ts
import { createTypographyPlugin, type TypographyApi } from '@v5md/plugin-typography'

const editor = new Editor({
  element,
  plugins: [createTypographyPlugin({ defaultSize: 18 })],
})

const typography = editor.getPlugin<TypographyApi>('typography')!
typography.api.setFontSize(20)
console.log(typography.api.getFontSize())
typography.api.resetFontSize()
```

## API

| Method | Description |
| --- | --- |
| `setFontSize(px)` | Sets editor font size (default allowed range `10`–`40`) |
| `getFontSize()` | Reads current computed font size |
| `resetFontSize()` | Restores the font size before plugin installation |
| `getDefaultSize()` | Reads configured default font size |

The original font size is restored automatically on `destroy` or `handle.dispose()`.
