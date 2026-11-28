# v5md Capacitor 示例（TypeScript + Vite + Capacitor Plugins）

[English](README.en.md) | 简体中文

演示如何在 Capacitor 应用中直接挂载 `@v5md/view` 与 `@v5md/bridge`，并通过自定义 `BridgeTransport` 将 `native.*` 请求与 `event.haptic` 直连到 Capacitor 官方原生插件。

## 安装与运行

```bash
cd examples/capacitor
npm install
npm run dev
```

同步到 iOS / Android 原生壳工程：

```bash
npm run build
npx cap add ios
npx cap add android
npx cap sync
npx cap open ios
```

## 实现要点

- **零额外嵌套 WebView**：Capacitor 应用本身运行在原生 WebView 中，因此直接在同一 JS 上下文中调用 `mountBridge({ element, transport })`，以模式 B（原生/外壳工具条 + `layout: 'mobile'`、`toolbar: false`）挂载编辑器。
- **自定义 `BridgeTransport`**：`src/capacitorBridge.ts` 实现了一个内存双向 `BridgeTransport`，监听 `event.selectionState`、`event.haptic` 与 `native.*` 请求，并分别对接：
  - `native.pickImage` → `@capacitor/camera`（`Camera.getPhoto`）
  - `native.openLink` → `@capacitor/browser`（`Browser.open`）
  - `native.copy` → `@capacitor/clipboard`（`Clipboard.write`）
  - `native.exportFile` → `@capacitor/filesystem`（写入 Cache）+ `@capacitor/share`（`Share.share`）
  - `event.haptic` → `@capacitor/haptics`
  - 软键盘避让 → `@capacitor/keyboard` 结合 CSS `--cap-keyboard-height`
