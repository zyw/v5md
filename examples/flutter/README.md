# v5md Flutter 示例（Dart + `webview_flutter`）

[English](README.en.md) | 简体中文

演示如何通过 `webview_flutter` 与 `@v5md/bridge` 在 Flutter 应用中接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/flutter/assets/v5md/`（包含 `embed.html` 与 `assets/`）。

## 运行步骤

```bash
cd examples/flutter
flutter create . --platforms=ios,android
flutter pub get
flutter run
```

> 说明：`flutter create .` 会补全当前 Flutter SDK 对应的 `android/` 与 `ios/` 工程壳文件；已有的 `pubspec.yaml` 与 `lib/` 不会被覆盖。
> 若在 Android 上加载 Flutter 本地资源遇到 `<script type="module">` 的 `file://` 跨域限制，可在生产工程中通过 `shelf` / `webview_flutter_android` 启用本地静态服务或加载托管 HTTPS 地址。

## 实现要点

- **双向通道**：`WebViewController` 注册名为 `V5mdFlutter` 的 `JavaScriptChannel` 接收事件与请求，并通过 `controller.runJavaScript("window.__v5mdBridgeReceive(...)")` 下发原生指令与响应。
- **上下文工具条**：`V5mdToolbar` 监听 `V5mdBridgeController`，在格式条、表格操作条（`inTable`）与图片宽度档位条（`inImage`）之间自动切换。
- **原生能力对接**：
  - `native.pickImage` → `image_picker`
  - `native.openLink` → `url_launcher`
  - `native.copy` → `Clipboard.setData`
  - `native.exportFile` → Base64 解码写入临时文件后调用 `share_plus`
  - `event.haptic` → `HapticFeedback.lightImpact` / `selectionClick`
