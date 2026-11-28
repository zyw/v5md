# playground-mobile

English | [简体中文](README.md)

Mobile interactive demo (**Mode B: Native App Toolbar + Web Content**) built with Vue 3, `@v5md/bridge`, and `@v5md/view`.

## Run

```bash
npm run dev:mobile
```

## Build & Offline Embed Bundle

```bash
npm run build:mobile
```

Outputs are generated in `dist/` with relative paths (`base: './'`):
- `index.html`: interactive playground with a 390px phone frame and simulated native toolbar.
- `embed.html`: frameless standalone WebView host entry bundling `@v5md/bridge` and all official plugins, ready to drop into iOS Bundle, Android `assets/`, Flutter assets, or UniApp `hybrid/html/`.
