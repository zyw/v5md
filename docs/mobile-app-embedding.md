# 移动端 App 嵌入指南（模式 B：原生工具条 + Web 正文）

`@v5md/bridge` 为 `@v5md/view` 提供面向移动端 App WebView 的双向通信桥接（JSON-RPC v1），默认采用 **模式 B**：Web 端只渲染正文区（`layout: 'mobile'`、`toolbar: false`、`toolbarPlacement: 'none'`、`outline: false`），原生 App 通过 Bridge 接收实时格式状态来驱动原生键盘附属工具条，并通过标准方法控制编辑器。

## 快速挂载（Web 侧）

```ts
import '@v5md/view/theme.css'
import { mountBridge } from '@v5md/bridge'

const bridge = mountBridge({
  element: document.querySelector('#editor')!,
  editorOptions: {
    value: '# 笔记\n\n开始编写…',
    locale: 'zh-CN',
    theme: 'paper',
  },
})
```

`mountBridge()` 会自动探测以下运行环境（按优先级）：
`react-native` → `flutter` → `uniapp` → `capacitor` → `harmonyos` (`ArkWeb`) → `ios` (`WKWebView`) → `android` (`WebView`) → `iframe`。

## 通信协议（`v: 1`）

### 1. Native → Web 请求（`kind: 'request'`）

Web 端暴露 `window.__v5mdBridgeReceive(payload)` 与 `window.postMessage(payload, '*')` 两个入口：

```json
{ "v": 1, "kind": "request", "id": "req-1", "method": "editor.execCommand", "params": { "command": "bold" } }
```

| 方法 | 参数 | 返回 / 作用 |
| --- | --- | --- |
| `editor.init` | `{ value?, theme?, locale?, editable?, layout?, toolbar?, outline?, lazyContentSync? }` | 初始化编辑器并返回 `{ selectionState }` |
| `editor.setMarkdown` | `{ markdown }` | 整篇替换并重置历史 |
| `editor.getMarkdown` | — | 返回 `{ markdown }` |
| `editor.execCommand` | `{ command, args? }` | 执行内置或插件命令（`bold`、`heading1`~`3`、`bulletList`、`orderedList`、`taskList`、`quote`、`code`、`table`、`link` 等） |
| `editor.runTableCommand` | `{ command }` | 执行表格行列与对齐命令（`insertRowBelow`、`alignCenter` 等） |
| `editor.runBlockCommand` | `{ action }` | 对光标所在块执行 `up`/`down`/`before`/`after`/`delete` 或块转换 |
| `editor.resizeImage` | `{ percent?: 50 \| 75 \| 100, width?, height? }` | 按百分比档位或像素调整当前图片尺寸 |
| `editor.exportFile` | `{ kind: 'markdown' \| 'html' \| 'image' \| 'pdf', fileName? }` | 触发 `@v5md/plugin-export` 导出，配合 `onSaveFile` 走原生分享 |
| `editor.undo` / `editor.redo` | — | 撤销 / 重做，返回 `{ canUndo, canRedo }` |
| `editor.insertText` | `{ text }` | 在光标处插入文本 |
| `editor.insertImage` | `{ url, alt? }` | 恢复保存的选区并插入图片 |
| `editor.setTheme` / `editor.setLocale` / `editor.setEditable` / `editor.setLayout` | 对应字段 | 动态切换主题、语言、只读预览、布局 |
| `editor.openFind` | — | 打开内置查找栏 |
| `editor.toggleOutline` / `editor.getOutline` | `{ visible? }` / — | 开关底部大纲抽屉 / 获取标题列表 |
| `editor.focus` / `editor.focusAt` / `editor.blur` | `—` / `{ offset }` / `—` | 控制焦点与光标位置 |
| `editor.getSelectionState` | — | 主动拉取当前格式状态 |

### 2. Web → Native 事件（`kind: 'event'`）

| 事件 | 载荷 | 用途 |
| --- | --- | --- |
| `event.ready` | `{ platform, layout, selectionState }` | 编辑器挂载完成 |
| `event.change` | `{ markdown, dirty }`（`lazyContentSync: true` 时仅 `{ dirty: true }`） | 文档变更通知（默认 150ms 防抖） |
| `event.selectionState` | `{ formats, headingLevel, inTable, tableAlign, canUndo, canRedo, editable, sourceMode, focused, cursorRect }` | 驱动原生工具条按钮高亮与禁用态 |
| `event.keyboardChange` | `{ height, offsetTop, keyboardHeight, keyboardOpen }` | 软键盘高度变化 |
| `event.haptic` | `{ style: 'light' \| 'selection' }` | 触发原生触感反馈 |

### 3. Web → Native 请求（`kind: 'request'`）

| 方法 | 参数 | 原生应返回（`kind: 'response'`） |
| --- | --- | --- |
| `native.pickImage` | — | `{ url, alt? }`（编辑器会自动恢复选区并插入） |
| `native.openLink` | `{ url }` | `{ ok: true }`（App 决定内部浏览器或跳系统浏览器） |
| `native.copy` | `{ html, text }` | `{ copied: true }` |
| `native.exportFile` | `{ fileName, mimeType, base64 }` | `{ ok: true }`（走系统分享或文件存储） |

---

## 各技术栈最小接入示例

### iOS（Swift `WKWebView`）

```swift
// 1. 注册消息处理器与脚本回调
let config = WKWebViewConfiguration()
config.userContentController.add(self, name: "v5md")

// 2. WKScriptMessageHandler 接收 Web -> Native 消息
func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
  guard let dict = message.body as? [String: Any],
        let kind = dict["kind"] as? String else { return }
  if kind == "event", dict["event"] as? String == "event.selectionState" {
    // 根据 payload.formats / inTable / canUndo / canRedo 更新 inputAccessoryView 工具条
  } else if kind == "request", let id = dict["id"] as? String, let method = dict["method"] as? String {
    if method == "native.pickImage" {
      // 调起 PHPickerViewController 上传后回传：
      sendResponse(id: id, result: ["url": uploadedUrl, "alt": "photo"])
    } else if method == "native.openLink" {
      // SFSafariViewController 或 UIApplication.shared.open
      sendResponse(id: id, result: ["ok": true])
    }
  }
}

// 3. 原生工具条点击 -> 调用 Web
func execV5Command(_ command: String) {
  let js = "window.__v5mdBridgeReceive({v:1,kind:'request',id:'ios-1',method:'editor.execCommand',params:{command:'\\(command)'}})"
  webView.evaluateJavaScript(js)
}
```

> 建议：隐藏 `WKWebView` 默认自带的键盘上方辅助栏（或使用自定义 `inputAccessoryView`），并在页面 `<meta name="viewport">` 中设置 `width=device-width, initial-scale=1.0, viewport-fit=cover`。

### Android（Kotlin `WebView`）

```kotlin
// Activity 设置 android:windowSoftInputMode="adjustResize"
class V5mdJsBridge(private val webView: WebView) {
  @JavascriptInterface
  fun postMessage(raw: String) {
    val json = JSONObject(raw)
    when (json.optString("kind")) {
      "event" -> if (json.optString("event") == "event.selectionState") {
        // 切回主线程更新原生底部工具条状态
      }
      "request" -> {
        val id = json.getString("id")
        when (json.getString("method")) {
          "native.pickImage" -> { /* 选图上传后 evaluateJavascript 回传 response */ }
          "native.openLink" -> { /* CustomTabsIntent 打开外链 */ }
        }
      }
    }
  }
}

webView.settings.javaScriptEnabled = true
webView.settings.domStorageEnabled = true
webView.addJavascriptInterface(V5mdJsBridge(webView), "V5mdAndroid")
```

### HarmonyOS（ArkTS + ArkUI + `ArkWeb`）

```ts
import { webview } from '@kit.ArkWeb'

class V5mdHarmonyBridge {
  private controller: webview.WebviewController

  constructor(controller: webview.WebviewController) {
    this.controller = controller
  }

  postMessage(raw: string): void {
    const msg = JSON.parse(raw) as Record<string, unknown>
    if (msg.kind === 'event' && msg.event === 'event.selectionState') {
      // 更新 ArkUI 底部原生工具条的激活态、禁用态与上下文模式（正文 / 表格 / 图片）
    } else if (msg.kind === 'request' && typeof msg.id === 'string') {
      if (msg.method === 'native.pickImage') {
        // 调用 @kit.MediaLibraryKit (photoAccessHelper.PhotoViewPicker) 选图后回传：
        this.sendResponse(msg.id, { url: uploadedUrl, alt: 'photo' })
      } else if (msg.method === 'native.openLink') {
        // 通过 UIAbilityContext.openLink 打开外链
        this.sendResponse(msg.id, { ok: true })
      }
    }
  }

  sendResponse(id: string, result: Record<string, unknown>): void {
    const payload = JSON.stringify({ v: 1, kind: 'response', id, ok: true, result })
    this.controller.runJavaScript(`window.__v5mdBridgeReceive(${payload})`)
  }
}

// 在 ArkUI 组件中挂载 ArkWeb 并注入 V5mdHarmony
Web({ src: 'https://v5md.local/embed.html', controller: this.controller })
  .javaScriptAccess(true)
  .domStorageAccess(true)
  .javaScriptProxy({
    object: this.bridge,
    name: 'V5mdHarmony',
    methodList: ['postMessage'],
    controller: this.controller,
  })
  .onInterceptRequest((event) => {
    // 拦截 https://v5md.local/*，从 rawfile/v5md/ 读取并返回对应 MIME Type，避免 ES Module 跨域限制
    return this.handleLocalAsset(event.request.getRequestUrl())
  })

// 原生工具条点击 -> 调用 Web
const execV5Command = (command: string) => {
  const payload = JSON.stringify({
    v: 1,
    kind: 'request',
    id: `oh-${Date.now()}`,
    method: 'editor.execCommand',
    params: { command },
  })
  this.controller.runJavaScript(`window.__v5mdBridgeReceive(${payload})`)
}
```

> 建议：在 `EntryAbility` 或页面中通过 `window.setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE)` 开启软键盘避让，使 ArkUI 底部原生工具条紧贴软键盘上方；离线包 `embed.html` 置于 `entry/src/main/resources/rawfile/v5md/` 并通过 `onInterceptRequest` 映射到虚拟 HTTPS 源加载。

### Flutter（`webview_flutter`）

```dart
final controller = WebViewController()
  ..setJavaScriptMode(JavaScriptMode.unrestricted)
  ..addJavaScriptChannel(
    'V5mdFlutter',
    onMessageReceived: (JavaScriptMessage msg) {
      final data = jsonDecode(msg.message) as Map<String, dynamic>;
      // 处理 event.selectionState 更新原生工具条，或响应 native.pickImage / native.openLink
    },
  );

// 调用编辑器命令
controller.runJavaScript(
  "window.__v5mdBridgeReceive(${jsonEncode({'v': 1, 'kind': 'request', 'id': 'fl-1', 'method': 'editor.execCommand', 'params': {'command': 'bold'}})})",
);
```

### React Native（`react-native-webview`）

```tsx
<WebView
  ref={webRef}
  source={{ uri: 'file:///android_asset/v5md/index.html' }} // 或本地 bundle
  keyboardDisplayRequiresUserAction={false}
  hideKeyboardAccessoryView={true}
  onMessage={(event) => {
    const msg = JSON.parse(event.nativeEvent.data)
    if (msg.kind === 'event' && msg.event === 'event.selectionState') {
      setToolbarState(msg.payload)
    }
  }}
/>

// 原生工具条触发：
const sendCommand = (command: string) => {
  const payload = JSON.stringify({ v: 1, kind: 'request', id: 'rn-1', method: 'editor.execCommand', params: { command } })
  webRef.current?.injectJavaScript(`window.__v5mdBridgeReceive(${payload}); true;`)
}
```

### UniApp（`<web-view>`）与 Capacitor

- **UniApp**：`@v5md/bridge` 自动识别 `window.uni.postMessage`，通过 `<web-view @message="onMessage">` 接收事件；调用方法可通过 `currentWebview.evalJS("window.__v5mdBridgeReceive(...)")`。
- **Capacitor**：自动识别 `Capacitor.isNativePlatform()`；当原生页面内嵌 WebView 时，可直接在同一 JS 上下文中挂载 `Editor`（`layout: 'mobile', toolbarPlacement: 'none'`）或通过自定义 `BridgeTransport` 连接到 Capacitor 原生插件（`Browser` / `Camera` / `Haptics` / `Share`）。

---

## 原生导出对接与离线宿主包

1. **导出插件接管原生分享/保存**：

```ts
import { createExportPlugin } from '@v5md/plugin-export'

const bridge = mountBridge({ element })
bridge.getEditor().use(
  createExportPlugin({
    locale: 'zh-CN',
    onSaveFile: bridge.createExportSaveHandler(),
  }),
)
```

当原生发送 `editor.exportFile`（如 `{ kind: 'pdf' }`）时，WebView 会自动生成文件并通过 `native.exportFile` 把 `{ fileName, mimeType, base64 }` 传给原生层调用系统分享或文件存储。

2. **纯 WebView 离线宿主入口（`embed.html`）与各平台完整示例**：

执行 `npm run build:mobile` 后，会在 `playground-mobile/dist/` 生成基于相对路径（`base: './'`）的纯 WebView 离线包 `embed.html`（无手机演示外框，自带 `@v5md/bridge` 与全套插件），可直接拷贝到 iOS Bundle、Android `assets/`、HarmonyOS `rawfile/`、Flutter assets 或 UniApp `hybrid/html/` 中通过本地文件协议或虚拟源加载。可通过 URL 查询参数预置初始主题与语言，如 `embed.html?theme=nord&locale=zh-CN`。

完整可集成示例工程（含原生工具条、相册选图、外链打开、剪贴板、系统分享与资源同步脚本）见 [`examples/`](../examples/README.md)：
- [iOS（Swift + SwiftUI + `WKWebView`）](../examples/ios/README.md)
- [Android（Kotlin + Jetpack Compose + `WebView`）](../examples/android/README.md)
- [HarmonyOS（ArkTS + ArkUI + `ArkWeb`）](../examples/harmonyos/README.md)
- [Flutter（Dart + `webview_flutter`）](../examples/flutter/README.md)
- [React Native（TypeScript + `react-native-webview`）](../examples/react-native/README.md)
- [UniApp（Vue 3 + `<web-view>`）](../examples/uniapp/README.md)
- [Capacitor（TypeScript + Vite + Capacitor Plugins）](../examples/capacitor/README.md)
