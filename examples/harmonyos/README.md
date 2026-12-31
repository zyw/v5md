# v5md HarmonyOS 示例（ArkTS + ArkUI + ArkWeb）

[English](README.en.md) | 简体中文

演示如何通过 HarmonyOS NEXT `ArkWeb`（`@kit.ArkWeb`）与 `@v5md/bridge` 在鸿蒙原生应用中接入 **模式 B（原生工具条 + Web 正文）**。

## 准备离线资源

在仓库根目录执行以下命令构建并同步 `embed.html`：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

资源会生成在 `examples/harmonyos/entry/src/main/resources/rawfile/v5md/`（包含 `embed.html` 与 `assets/`）。

## 在 DevEco Studio 中运行

1. 使用 DevEco Studio（HarmonyOS NEXT / API 12 或更新版本）打开 `examples/harmonyos/` 目录。
2. 确保已执行上一步同步离线资源，配置签名后连接真机或启动模拟器运行 `entry` 模块。

## 实现要点

- **通过 `onInterceptRequest` 加载 ES Module 离线包**：`embed.html` 使用 `<script type="module">` 打包。示例通过 `Web.onInterceptRequest` 将虚拟 HTTPS 源 `https://v5md.local/` 映射到 `resourceManager.getRawFileContentSync('v5md/...')` 并补全 `MIME Type`（`text/html`、`application/javascript`、`text/css` 等），避免 `resource://rawfile/` 协议下的模块脚本跨域限制。
- **双向桥接通道**：通过 `.javaScriptProxy({ name: 'V5mdHarmony', methodList: ['postMessage'], ... })` 向 Web 侧注入 `window.V5mdHarmony.postMessage(json)`；原生指令与能力回执通过 `controller.runJavaScript("window.__v5mdBridgeReceive(...)")` 下发。
- **软键盘避让**：在窗口阶段设置 `windowClass.setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE)`，ArkUI 底部原生工具条紧贴软键盘上方，并根据 `event.selectionState` 在正文格式栏、表格栏（`inTable`）与图片宽度栏（`inImage`）之间自动切换。
- **原生能力对接**：
  - `native.pickImage` → `@kit.MediaLibraryKit`（`photoAccessHelper.PhotoViewPicker`）
  - `native.openLink` → `@kit.AbilityKit`（`UIAbilityContext.openLink`）
  - `native.copy` → `@kit.BasicServicesKit`（`pasteboard.getSystemPasteboard()`，同时写入 HTML 与纯文本）
  - `native.exportFile` → Base64 解码写入应用 `cacheDir`，通过 `@kit.ShareKit`（`systemShare.ShareController`）或 `@kit.CoreFileKit`（`picker.DocumentViewPicker`）分享/保存
  - `event.haptic` → `@kit.SensorServiceKit`（`vibrator.startVibration`）
