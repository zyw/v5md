# v5md Android Example (Kotlin + Jetpack Compose + WebView)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in an Android app using `WebView`, Jetpack Compose, and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/android/app/src/main/assets/v5md/` (`embed.html` and `assets/`).

## Run in Android Studio

1. Open `examples/android/` in Android Studio (Ladybug or newer, JDK 17).
2. Make sure assets are synced, then run the `app` module on an emulator or device.

## Highlights

- **Loading ES module assets via `WebViewAssetLoader`**: Because `embed.html` uses `<script type="module">`, loading directly via `file:///android_asset/` triggers module CORS restrictions. This example maps `assets/v5md/` to `https://appassets.androidplatform.net/assets/v5md/embed.html` using `androidx.webkit.WebViewAssetLoader`.
- **Thread-safe bridge**: Web posts JSON strings to `window.V5mdAndroid.postMessage(json)`. `@JavascriptInterface` runs on a background thread and posts UI/state updates back to the main thread; native commands run via `webView.evaluateJavascript("window.__v5mdBridgeReceive(...)", null)`.
- **Keyboard avoidance**: `AndroidManifest.xml` sets `android:windowSoftInputMode="adjustResize"`, and the Compose bottom toolbar uses `imePadding()`.
- **Native handlers**:
  - `native.pickImage` → `ActivityResultContracts.PickVisualMedia`
  - `native.openLink` → Chrome Custom Tabs (with system browser fallback)
  - `native.copy` → `ClipboardManager` (`ClipData.newHtmlText`)
  - `native.exportFile` → Decodes base64 to cache and shares via `FileProvider`
  - `event.haptic` → `View.performHapticFeedback`
