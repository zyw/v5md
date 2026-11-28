# v5md Android 示例（Kotlin + Jetpack Compose + WebView）

[English](README.en.md) | 简体中文

演示如何通过 Android `WebView` 与 `@v5md/bridge` 在原生应用中接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/android/app/src/main/assets/v5md/`（包含 `embed.html` 与 `assets/`）。

## 在 Android Studio 中运行

1. 使用 Android Studio（Ladybug 或更新版本，JDK 17）打开 `examples/android/` 目录。
2. 确保已执行上一步同步资源，然后连接设备或启动模拟器运行 `app` 模块。

## 实现要点

- **通过 `WebViewAssetLoader` 加载 ES Module 离线包**：`embed.html` 使用 `<script type="module">` 打包。示例使用 `androidx.webkit.WebViewAssetLoader` 将 `assets/v5md/` 映射为 `https://appassets.androidplatform.net/assets/v5md/embed.html`，避免 `file://` 协议下的模块脚本跨域限制。
- **双向通道与线程切换**：Web 侧调用 `window.V5mdAndroid.postMessage(json)`，Android 侧 `@JavascriptInterface` 运行在后台桥接线程，解析后切回主线程更新 Compose 状态；原生指令通过 `webView.evaluateJavascript("window.__v5mdBridgeReceive(...)", null)` 下发。
- **软键盘避让**：`AndroidManifest.xml` 配置 `android:windowSoftInputMode="adjustResize"`，Compose 底部工具条配合 `imePadding()` 紧贴软键盘上方。
- **原生能力对接**：
  - `native.pickImage` → `ActivityResultContracts.PickVisualMedia`
  - `native.openLink` → Chrome Custom Tabs（自动回退系统浏览器）
  - `native.copy` → `ClipboardManager`（`ClipData.newHtmlText`）
  - `native.exportFile` → Base64 解码写入缓存目录，通过 `FileProvider` 唤起系统分享
  - `event.haptic` → `View.performHapticFeedback`
