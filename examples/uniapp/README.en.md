# v5md UniApp Example (Vue 3 + `<web-view>`)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in UniApp (App-Plus / H5) using `<web-view>` and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/uniapp/hybrid/html/v5md/` (`embed.html` and `assets/`).

## App-Plus `uni.webview.js` Setup

`@v5md/bridge` switches to the `uniapp` transport automatically when `window.uni.postMessage` is detected:

- **Option A (Recommended)**: Include the official `uni.webview.1.5.5.js` in `embed.html` or a wrapper page and mount the editor after `UniAppJSBridgeReady`.
- **Option B**: Inject it from App-Plus `onReady` via `wv.appendJsFile('_www/static/uni.webview.1.5.5.js')`.

> `<web-view @message="onMessage">` receives `event.detail.data` as an array (one entry per `uni.postMessage({ data })` call). The example iterates over the array to dispatch every message.

## Highlights

- **Bidirectional channel**: `<web-view @message="onWebMessage">` receives events/requests; native commands are sent via `currentWebview.evalJS("window.__v5mdBridgeReceive(...)")` (with an `iframe.contentWindow.postMessage` fallback on H5).
- **Native handlers**:
  - `native.pickImage` → `uni.chooseImage`
  - `native.openLink` → `plus.runtime.openURL` (`window.open` on H5)
  - `native.copy` → `uni.setClipboardData`
  - `native.exportFile` → `plus.share.sendWithSystem`
  - `event.haptic` → `uni.vibrateShort`
