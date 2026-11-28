# playground-mobile

[English](README.en.md) | 简体中文

移动端（模式 B：App 原生工具条 + Web 正文）交互示例，基于 Vue 3 + `@v5md/bridge` + `@v5md/view`。

## 运行

```bash
npm run dev:mobile
```

## 构建与离线宿主入口

```bash
npm run build:mobile
```

构建产物位于 `dist/`（使用相对路径 `base: './'`）：
- `index.html`：带 390px 手机外框与模拟原生工具条的交互演示页。
- `embed.html`：无外框的纯 WebView 离线宿主入口（内置 `@v5md/bridge` 与全套插件，可直接放入 iOS Bundle / Android `assets/` / Flutter assets）。
