# v5md Capacitor Example (TypeScript + Vite + Capacitor Plugins)

English | [简体中文](README.md)

Demonstrates mounting `@v5md/view` and `@v5md/bridge` directly inside a Capacitor app with a custom `BridgeTransport` wired to official Capacitor plugins.

## Install & Run

```bash
cd examples/capacitor
npm install
npm run dev
```

Sync to native iOS / Android shells:

```bash
npm run build
npx cap add ios
npx cap add android
npx cap sync
npx cap open ios
```

## Highlights

- **Single WebView**: Because Capacitor runs inside a native WebView, `mountBridge({ element, transport })` mounts directly in the same JS context in Mode B (`layout: 'mobile'`, `toolbar: false`).
- **Custom `BridgeTransport`**: `src/capacitorBridge.ts` implements an in-memory bidirectional transport listening to `event.selectionState`, `event.haptic`, and `native.*` requests:
  - `native.pickImage` → `@capacitor/camera` (`Camera.getPhoto`)
  - `native.openLink` → `@capacitor/browser` (`Browser.open`)
  - `native.copy` → `@capacitor/clipboard` (`Clipboard.write`)
  - `native.exportFile` → `@capacitor/filesystem` (Cache) + `@capacitor/share` (`Share.share`)
  - `event.haptic` → `@capacitor/haptics`
  - Soft-keyboard avoidance → `@capacitor/keyboard` updating CSS `--cap-keyboard-height`
