# `@v5md/bridge`

[English](README.en.md) | 简体中文

`v5md` 移动端 App WebView 双向通信桥接包，默认以 **模式 B（App 原生工具条 + Web 正文）** 运行。

## 安装

```bash
npm install @v5md/bridge @v5md/view
```

## 用法

```ts
import '@v5md/view/theme.css'
import { mountBridge } from '@v5md/bridge'

const bridge = mountBridge({
  element: document.querySelector('#editor')!,
  editorOptions: {
    value: '# 标题\n',
    locale: 'zh-CN',
  },
})
```

完整协议与 iOS / Android / HarmonyOS / Flutter / React Native / UniApp / Capacitor 接入示例见 [`docs/mobile-app-embedding.md`](../../docs/mobile-app-embedding.md)。
