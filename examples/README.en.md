# v5md Mobile Integration Examples (Mode B)

English | [简体中文](README.md)

This directory contains integration examples for **iOS**, **Android**, **HarmonyOS**, **Flutter**, **React Native**, **UniApp**, and **Capacitor**, demonstrating **Mode B (Native Toolbar + Web Content)** via `@v5md/bridge`.

## Examples

| Platform | Directory | Stack | Bridge Channel |
| --- | --- | --- | --- |
| iOS | [`ios/`](ios/README.en.md) | Swift + SwiftUI + `WKWebView` | `WKScriptMessageHandler` (`v5md`) |
| Android | [`android/`](android/README.en.md) | Kotlin + Jetpack Compose + `WebView` | `@JavascriptInterface` (`V5mdAndroid`) |
| HarmonyOS | [`harmonyos/`](harmonyos/README.en.md) | ArkTS + ArkUI + `ArkWeb` | `javaScriptProxy` (`V5mdHarmony`) |
| Flutter | [`flutter/`](flutter/README.en.md) | Dart + `webview_flutter` | `JavaScriptChannel` (`V5mdFlutter`) |
| React Native | [`react-native/`](react-native/README.en.md) | TypeScript + `react-native-webview` | `ReactNativeWebView.postMessage` |
| UniApp | [`uniapp/`](uniapp/README.en.md) | Vue 3 `<script setup>` + `<web-view>` | `uni.postMessage` + `evalJS` |
| Capacitor | [`capacitor/`](capacitor/README.en.md) | TypeScript + Vite + Capacitor Plugins | Custom `BridgeTransport` wired to native plugins |

## Syncing Offline WebView Assets (iOS / Android / HarmonyOS / Flutter / React Native / UniApp)

Except for Capacitor (which bundles `@v5md/view` and `@v5md/bridge` directly in its web layer), the other 6 platforms load the standalone offline `embed.html` bundle built from `playground-mobile` (no phone frame, includes `@v5md/bridge` and all official plugins).

Run from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

The script copies `playground-mobile/dist/embed.html` and `assets/` into each example's local asset directory (ignored by `.gitignore`).

## Shared Bridge Capabilities

Every example implements the full `@v5md/bridge` v1 lifecycle:

1. **Web → Native events**:
   - `event.ready`: Initializes the editor with sample Markdown, theme, and locale via `editor.init`.
   - `event.change`: Syncs document changes and dirty state.
   - `event.selectionState`: Updates native toolbar active/disabled states and switches contextually between Format, Table (`inTable`), and Image (`inImage`) toolbars.
   - `event.keyboardChange`: Reports soft-keyboard height changes.
   - `event.haptic`: Triggers native haptic feedback.
2. **Web → Native capability requests** (returning `kind: 'response'`):
   - `native.pickImage`: Opens system photo picker and returns a URL or data URL.
   - `native.openLink`: Opens external URLs in an in-app or system browser.
   - `native.copy`: Writes rich text / plain text to the system clipboard.
   - `native.exportFile`: Receives `base64` export payloads (Markdown / HTML / PDF) and opens the native share sheet.
3. **Native → Web commands**:
   - Formatting (`editor.execCommand`), table editing (`editor.runTableCommand`), image resizing (`editor.resizeImage`), undo/redo (`editor.undo` / `editor.redo`), outline (`editor.toggleOutline`), find (`editor.openFind`), theme/preview toggling (`editor.setTheme` / `editor.setEditable`), and export (`editor.exportFile`).

See [`docs/mobile-app-embedding.md`](../docs/mobile-app-embedding.md) for the full protocol specification.
