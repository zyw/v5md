# v5md iOS Example (Swift + SwiftUI + WKWebView)

English | [简体中文](README.md)

Demonstrates **Mode B (Native Toolbar + Web Content)** in an iOS app using `WKWebView` and `@v5md/bridge`.

## Prepare Offline Assets

Build and sync `embed.html` from the repository root:

```bash
npm run build:mobile
node examples/sync-embed.mjs
```

Assets are copied to `examples/ios/Resources/v5md/` (`embed.html` and `assets/`).

## Xcode Setup

1. Create a new **iOS App** project in Xcode (SwiftUI, Deployment Target >= iOS 16.0).
2. Add the Swift files in `Sources/` to the App target.
3. Drag `Resources/v5md` into Xcode using **Create folder references** (blue folder icon) and enable **Copy Bundle Resources**, so `Bundle.main.url(forResource: "embed", withExtension: "html", subdirectory: "v5md")` resolves at runtime.
4. Alternatively, add this directory as a local Swift Package (`File -> Add Package Dependencies -> Add Local...`), link `V5mdExample`, and bundle `Resources/v5md` in the app target.

## Highlights

- **Bidirectional channel**: `WKUserContentController` registers the `v5md` handler via a weak proxy to avoid retain cycles; Web posts via `window.webkit.messageHandlers.v5md.postMessage`, and native dispatches via `window.__v5mdBridgeReceive(...)`.
- **Contextual toolbar**: `V5mdToolbarView` observes `event.selectionState` and switches automatically between Format, Table (`inTable`), and Image (`inImage`) controls.
- **Native handlers**:
  - `native.pickImage` → `PHPickerViewController`
  - `native.openLink` → `SFSafariViewController`
  - `native.copy` → `UIPasteboard.general` (writes both HTML and plain text)
  - `native.exportFile` → Decodes base64 to a temporary file and presents `UIActivityViewController`
  - `event.haptic` → `UIImpactFeedbackGenerator` / `UISelectionFeedbackGenerator`
