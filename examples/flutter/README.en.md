# v5md Flutter Example (Dart + `webview_flutter`)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in a Flutter app using `webview_flutter` and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/flutter/assets/v5md/` (`embed.html` and `assets/`).

## Run

```bash
cd examples/flutter
flutter create . --platforms=ios,android
flutter pub get
flutter run
```

> Note: `flutter create .` generates platform runner files (`android/` and `ios/`) without overwriting `pubspec.yaml` or `lib/`.  
> If loading local Flutter assets on Android hits `file://` CORS restrictions for `<script type="module">`, serve the assets from a lightweight local HTTP server (e.g. `shelf`) or a hosted HTTPS URL in production.

## Highlights

- **Bidirectional channel**: `WebViewController` registers the `V5mdFlutter` `JavaScriptChannel` to receive events/requests and executes `controller.runJavaScript("window.__v5mdBridgeReceive(...)")` to send commands and responses.
- **Contextual toolbar**: `V5mdToolbar` listens to `V5mdBridgeController` and switches automatically between Format, Table (`inTable`), and Image (`inImage`) controls.
- **Native handlers**:
  - `native.pickImage` → `image_picker`
  - `native.openLink` → `url_launcher`
  - `native.copy` → `Clipboard.setData`
  - `native.exportFile` → Decodes base64 to a temp file and shares via `share_plus`
  - `event.haptic` → `HapticFeedback.lightImpact` / `selectionClick`
