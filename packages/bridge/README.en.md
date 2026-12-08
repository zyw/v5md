# `@v5md/bridge`

English | [简体中文](README.md)

Bidirectional WebView bridge for `v5md` mobile apps, defaulting to **Mode B (Native App Toolbar + Web Content)**.

## Install

```bash
npm install @v5md/bridge @v5md/view
```

## Usage

```ts
import '@v5md/view/theme.css'
import { mountBridge } from '@v5md/bridge'

const bridge = mountBridge({
  element: document.querySelector('#editor')!,
  editorOptions: {
    value: '# Title\n',
    locale: 'en',
  },
})
```

See [`docs/mobile-app-embedding.md`](../../docs/mobile-app-embedding.md) and [`examples/README.en.md`](../../examples/README.en.md) for the full protocol and integration examples for iOS / Android / HarmonyOS / Flutter / React Native / UniApp / Capacitor.
