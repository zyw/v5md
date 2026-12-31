# v5md HarmonyOS Example (ArkTS + ArkUI + ArkWeb)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in a HarmonyOS NEXT app using `ArkWeb` (`@kit.ArkWeb`), ArkUI, and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/harmonyos/entry/src/main/resources/rawfile/v5md/` (`embed.html` and `assets/`).

## Run in DevEco Studio

1. Open `examples/harmonyos/` in DevEco Studio (HarmonyOS NEXT / API 12 or newer).
2. Make sure offline assets are synced, configure signing, and run the `entry` module on an emulator or device.

## Highlights

- **Loading ES module assets via `onInterceptRequest`**: Because `embed.html` uses `<script type="module">`, loading directly via `resource://rawfile/` can hit module CORS restrictions. This example intercepts `https://v5md.local/*` in `Web.onInterceptRequest`, reads files via `resourceManager.getRawFileContentSync('v5md/...')`, and responds with explicit MIME types (`text/html`, `application/javascript`, `text/css`, etc.).
- **Bidirectional bridge**: Exposes `window.V5mdHarmony.postMessage(json)` via `.javaScriptProxy({ name: 'V5mdHarmony', methodList: ['postMessage'], ... })`; native commands and capability responses are sent back via `controller.runJavaScript("window.__v5mdBridgeReceive(...)")`.
- **Keyboard avoidance**: Enables `windowClass.setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE)` so the ArkUI bottom toolbar stays docked above the soft keyboard and switches contextually between Format, Table (`inTable`), and Image (`inImage`) toolbars from `event.selectionState`.
- **Native handlers**:
  - `native.pickImage` → `@kit.MediaLibraryKit` (`photoAccessHelper.PhotoViewPicker`)
  - `native.openLink` → `@kit.AbilityKit` (`UIAbilityContext.openLink`)
  - `native.copy` → `@kit.BasicServicesKit` (`pasteboard.getSystemPasteboard()`, writing HTML and plain text)
  - `native.exportFile` → Decodes base64 to `cacheDir` and shares/saves via `@kit.ShareKit` (`systemShare.ShareController`) or `@kit.CoreFileKit` (`picker.DocumentViewPicker`)
  - `event.haptic` → `@kit.SensorServiceKit` (`vibrator.startVibration`)
