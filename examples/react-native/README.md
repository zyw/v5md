# v5md React Native 示例（TypeScript + `react-native-webview`）

[English](README.en.md) | 简体中文

演示如何通过 `react-native-webview` 与 `@v5md/bridge` 在 React Native 应用中接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/react-native/assets/v5md/`（包含 `embed.html` 与 `assets/`）。

## 集成到 React Native 工程

```bash
npm install react-native-webview react-native-image-picker @react-native-clipboard/clipboard react-native-fs react-native-share
cd ios && pod install
```

- **iOS**：将 `assets/v5md` 作为 Folder Reference 拖入 Xcode 工程资源目录，或加载本地静态地址。
- **Android**：将 `assets/v5md` 拷贝到 `android/app/src/main/assets/v5md/`，即可通过 `file:///android_asset/v5md/embed.html` 加载。

## 实现要点

- **双向通道**：Web 侧自动探测 `window.ReactNativeWebView.postMessage`，React Native 侧通过 `<WebView onMessage={...} />` 接收 JSON，并通过 `webViewRef.current?.injectJavaScript(...)` 调用 `window.__v5mdBridgeReceive(...)`。
- **键盘辅助条**：配置 `hideKeyboardAccessoryView={true}` 隐藏 iOS WebView 默认辅助条，改用原生 `V5mdToolbar` 配合 `KeyboardAvoidingView` 贴合软键盘。
- **原生能力对接**：
  - `native.pickImage` → `react-native-image-picker`
  - `native.openLink` → `Linking.openURL`
  - `native.copy` → `@react-native-clipboard/clipboard`
  - `native.exportFile` → `react-native-fs` 写入临时文件 + `react-native-share`
  - `event.haptic` → `Vibration.vibrate`
