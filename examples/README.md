# v5md 移动端接入示例（Mode B）

[English](README.en.md) | 简体中文

本目录包含面向 **iOS**、**Android**、**HarmonyOS（鸿蒙）**、**Flutter**、**React Native**、**UniApp** 与 **Capacitor** 的集成示例，展示如何通过 `@v5md/bridge` 在原生 App 中实现 **模式 B（原生工具条 + Web 正文）**。

## 示例目录

| 平台 | 目录 | 技术栈 | 通信通道 |
| --- | --- | --- | --- |
| iOS | [`ios/`](ios/README.md) | Swift + SwiftUI + `WKWebView` | `WKScriptMessageHandler` (`v5md`) |
| Android | [`android/`](android/README.md) | Kotlin + Jetpack Compose + `WebView` | `@JavascriptInterface` (`V5mdAndroid`) |
| HarmonyOS | [`harmonyos/`](harmonyos/README.md) | ArkTS + ArkUI + `ArkWeb` | `javaScriptProxy` (`V5mdHarmony`) |
| Flutter | [`flutter/`](flutter/README.md) | Dart + `webview_flutter` | `JavaScriptChannel` (`V5mdFlutter`) |
| React Native | [`react-native/`](react-native/README.md) | TypeScript + `react-native-webview` | `ReactNativeWebView.postMessage` |
| UniApp | [`uniapp/`](uniapp/README.md) | Vue 3 `<script setup>` + `<web-view>` | `uni.postMessage` + `evalJS` |
| Capacitor | [`capacitor/`](capacitor/README.md) | TypeScript + Vite + Capacitor Plugins | 自定义 `BridgeTransport` 直连原生插件 |

## 离线宿主资源同步（iOS / Android / HarmonyOS / Flutter / React Native / UniApp）

除 Capacitor 直接在 Web 层打包 `@v5md/view` 与 `@v5md/bridge` 外，其余 6 个平台均加载 `playground-mobile` 构建出的纯 WebView 离线包 `embed.html`（无手机演示外框，内置 `@v5md/bridge` 与全套插件）。

在仓库根目录执行：

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

脚本会将 `playground-mobile/dist/embed.html` 与 `assets/` 自动复制到 6 个示例项目的本地资源目录（这些复制产物已加入 `.gitignore`）。

## 统一接入能力

所有示例均实现了完整的 `@v5md/bridge` v1 协议生命周期：

1. **Web → Native 事件**：
   - `event.ready`：接收就绪事件后通过 `editor.init` 注入初始 Markdown、主题与语言。
   - `event.change`：同步文档变更与未保存状态。
   - `event.selectionState`：根据光标状态实时更新原生工具条激活态、禁用态，并在正文工具条 / 表格工具条（`inTable`）/ 图片宽度栏（`inImage`）之间自动切换。
   - `event.keyboardChange`：感知软键盘高度变化。
   - `event.haptic`：触发原生轻触震动反馈。
2. **Web → Native 能力代理请求**（带 `kind: 'response'` 回传）：
   - `native.pickImage`：调用系统相册选图并回传图片地址或 Data URL。
   - `native.openLink`：调用系统/应用内浏览器打开外部链接。
   - `native.copy`：写入系统富文本/纯文本剪贴板。
   - `native.exportFile`：接收导出的 `base64` 文件（Markdown / HTML / PDF），调用系统分享面板或保存。
3. **Native → Web 指令**：
   - 格式化（`editor.execCommand`）、表格编辑（`editor.runTableCommand`）、图片缩放（`editor.resizeImage`）、撤销/重做（`editor.undo` / `editor.redo`）、大纲（`editor.toggleOutline`）、查找（`editor.openFind`）、主题与预览切换（`editor.setTheme` / `editor.setEditable`）、导出（`editor.exportFile`）。

协议完整定义见 [`docs/mobile-app-embedding.md`](../docs/mobile-app-embedding.md)。
