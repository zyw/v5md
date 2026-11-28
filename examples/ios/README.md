# v5md iOS 示例（Swift + SwiftUI + WKWebView）

[English](README.en.md) | 简体中文

演示如何通过 `WKWebView` 与 `@v5md/bridge` 在 iOS 原生应用中接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/ios/Resources/v5md/`（包含 `embed.html` 与 `assets/`）。

## Xcode 集成步骤

1. 在 Xcode 中新建 **iOS App** 工程（SwiftUI，Deployment Target >= iOS 16.0）。
2. 将 `Sources/` 下的 Swift 文件加入 App Target。
3. 将 `Resources/v5md` 以 **Create folder references**（蓝色文件夹）方式拖入 Xcode 工程并勾选 **Copy Bundle Resources**，确保运行时可通过 `Bundle.main.url(forResource: "embed", withExtension: "html", subdirectory: "v5md")` 读取。
4. 也可将本目录作为本地 Swift Package 引入（`File -> Add Package Dependencies -> Add Local...`），并在主 App Target 中链接 `V5mdExample` 库与打包 `Resources/v5md` 资源。

## 实现要点

- **双向通道**：`WKUserContentController` 注册 `v5md` 消息处理器（使用弱引用代理避免循环引用），Web 侧通过 `window.webkit.messageHandlers.v5md.postMessage` 发送事件与请求；原生侧通过 `window.__v5mdBridgeReceive(...)` 下发命令与响应。
- **上下文工具条**：`V5mdToolbarView` 监听 `event.selectionState`，在正文格式条、表格操作条（`inTable`）与图片宽度档位条（`inImage`）间自动切换。
- **原生能力对接**：
  - `native.pickImage` → `PHPickerViewController`
  - `native.openLink` → `SFSafariViewController`
  - `native.copy` → `UIPasteboard.general`（同时写入 HTML 与纯文本）
  - `native.exportFile` → Base64 解码写入临时目录后唤起 `UIActivityViewController`
  - `event.haptic` → `UIImpactFeedbackGenerator` / `UISelectionFeedbackGenerator`
