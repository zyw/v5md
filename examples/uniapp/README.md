# v5md UniApp 示例（Vue 3 + `<web-view>`）

[English](README.en.md) | 简体中文

演示如何通过 UniApp `<web-view>` 与 `@v5md/bridge` 在 App-Plus / H5 端接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/uniapp/hybrid/html/v5md/`（包含 `embed.html` 与 `assets/`）。

## App-Plus 端 `uni.webview.js` 说明

`@v5md/bridge` 在检测到 `window.uni.postMessage` 时会自动切换到 `uniapp` 通道：

- **方式 A（推荐）**：在构建 `embed.html` 时或通过本地包装页引入官方 [`uni.webview.1.5.5.js`](https://gitcode.com/dcloud/uni-app/tree/dev/dist)，并在 `UniAppJSBridgeReady` 后挂载编辑器。
- **方式 B**：在 App-Plus `onReady` 拿到 `currentWebview` 后通过 `wv.appendJsFile('_www/static/uni.webview.1.5.5.js')` 注入。

> `<web-view @message="onMessage">` 收到的 `event.detail.data` 为数组（每次 `uni.postMessage({ data })` 追加一项），示例已按数组逐条分发处理。

## 实现要点

- **双向通道**：`<web-view @message="onWebMessage">` 接收 Web 事件与请求；Native → Web 通过 `currentWebview.evalJS("window.__v5mdBridgeReceive(...)")`（H5 下回退为 `iframe.contentWindow.postMessage`）下发。
- **原生能力对接**：
  - `native.pickImage` → `uni.chooseImage`（转 Base64 或路径回传）
  - `native.openLink` → `plus.runtime.openURL`（H5 下 `window.open`）
  - `native.copy` → `uni.setClipboardData`
  - `native.exportFile` → App-Plus 写入应用私有目录后调用 `uni.share` / `plus.share.sendWithSystem`
  - `event.haptic` → `uni.vibrateShort`
