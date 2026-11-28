# playground-react

English | [简体中文](README.md)

React playground for v5md: editor on the left, live Markdown source on the right.

## Start

From the repository root:

```bash
npm install
npm run dev:react
```

Open http://localhost:5174 (port is pinned to 5174 by `--strictPort`).

## Features

The top bar lets you toggle outline and toolbar visibility, undo/redo, open find/replace, switch between WYSIWYG and source mode, and enter/exit read-only preview. In source mode, left-hand line numbers can be toggled independently. Read-only preview disables text editing while keeping task checkboxes clickable. Font size and export controls come from `@v5md/plugin-typography` and `@v5md/plugin-export`, demonstrating external API plugins without toolbar buttons.

`V5Editor` binds `value` / `onChange` to the sample document in `samples/demo.ts`. Selecting or pasting an image converts it with `FileReader` to a data URL before inserting.

Vite aliases `@v5md/core`, `@v5md/view`, `@v5md/react`, and theme CSS directly to repository `src/` files, and `@v5md/sample` to `samples/demo.ts`, so edits hot-reload without running `npm run build` first.
