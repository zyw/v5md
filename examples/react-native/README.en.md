# v5md React Native Example (TypeScript + `react-native-webview`)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in a React Native app using `react-native-webview` and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/react-native/assets/v5md/` (`embed.html` and `assets/`).

## Integrate into a React Native App

```bash
npm install react-native-webview react-native-image-picker @react-native-clipboard/clipboard react-native-fs react-native-share
cd ios && pod install
```

- **iOS**: Add `assets/v5md` as a Folder Reference in Xcode, or serve from a local static server.
- **Android**: Copy `assets/v5md` into `android/app/src/main/assets/v5md/` to load via `file:///android_asset/v5md/embed.html`.

## Highlights

- **Bidirectional channel**: Web auto-detects `window.ReactNativeWebView.postMessage`, React Native receives JSON in `<WebView onMessage={...} />`, and commands are sent via `webViewRef.current?.injectJavaScript(...)` calling `window.__v5mdBridgeReceive(...)`.
- **Keyboard accessory bar**: `hideKeyboardAccessoryView={true}` hides the default iOS WebView accessory bar so `V5mdToolbar` sits cleanly above the keyboard inside `KeyboardAvoidingView`.
- **Native handlers**:
  - `native.pickImage` → `react-native-image-picker`
  - `native.openLink` → `Linking.openURL`
  - `native.copy` → `@react-native-clipboard/clipboard`
  - `native.exportFile` → `react-native-fs` + `react-native-share`
  - `event.haptic` → `Vibration.vibrate`
