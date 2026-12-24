import { Editor, type V5mdPlugin } from '@v5md/view'
import { createMermaidPlugin } from '@v5md/plugin-mermaid'
import '@v5md/view/theme.css'

interface SampleDoc {
  id: string
  filename: string
  content: string
}

const SAMPLE_DOCS: SampleDoc[] = [
  {
    id: 'welcome',
    filename: 'README.md',
    content: `# v5md — 所见即所得 Markdown 编辑器

**Markdown 字符串是唯一数据源**。把光标移进这一行，你会看到 \`**\` 自动显形；移开后只保留干净的排版结果。

## 为什么选择 v5md

- **标记按需显形**：输入 \`# \`、\`**粗体**\`、\`==高亮==\` 或 \`/斜杠命令\`，即刻排版
- **中文输入法友好**：组合输入期间不重绘 DOM，候选框零错位
- **框架无关**：薄封装 \`@v5md/vue\` 与 \`@v5md/react\`，也可 \`new Editor()\` 原生挂载
- **粘贴即转换**：网页、Word、飞书富文本粘贴自动转为标准 Markdown

> 提示：点击右上角「源码模式」可随时核对底层纯文本，或在顶部导航体验完整的 Vue / React 示例。
`,
  },
  {
    id: 'diagram',
    filename: 'architecture.md',
    content: `# 工作方式与图表

输入、粘贴与工具条命令都只改同一份 Markdown 字符串，再通过 \`micromark\` / \`mdast\` 解析成带偏移的语法树并重绘文档区：

\`\`\`mermaid
flowchart LR
  A[输入 / 粘贴 / 工具条] --> B[修改 Markdown 字符串]
  B --> C[micromark / mdast 解析]
  C --> D[重绘文档并还原光标偏移]
\`\`\`

行内公式同样开箱即用：选区偏移满足 $0 \\le \\text{anchor}, \\text{head} \\le \\text{length}$，无惧 DOM 重排。
`,
  },
  {
    id: 'quickstart',
    filename: 'quickstart.md',
    content: `# 三行代码接入项目

\`\`\`tsx
import { useState } from 'react'
import { V5Editor } from '@v5md/react'
import '@v5md/view/theme.css'

export function DocEditor() {
  const [md, setMd] = useState('# Hello v5md\\n')
  return <V5Editor value={md} onChange={setMd} locale="zh-CN" />
}
\`\`\`

| 框架 | 安装命令 | 绑定方式 |
| --- | --- | --- |
| Vue 3 | \`npm i vue @v5md/vue\` | \`v-model\` 双向绑定 |
| React 18/19 | \`npm i react react-dom @v5md/react\` | \`value\` / \`onChange\` |
| 原生 JS | \`npm i @v5md/view\` | \`new Editor({ element })\` |
`,
  },
]

export function initHeroEditor() {
  const mount = document.getElementById('hero-v5md-mount')
  if (!mount) return

  const docState = new Map<string, string>(SAMPLE_DOCS.map((d) => [d.id, d.content]))
  let activeId = SAMPLE_DOCS[0].id

  const statusChars = document.getElementById('hero-status-chars')
  const statusMode = document.getElementById('hero-status-mode')
  const btnWysiwyg = document.getElementById('hero-mode-wysiwyg')
  const btnSource = document.getElementById('hero-mode-source')

  const syncTheme = () => {
    const isNight = document.documentElement.dataset.theme === 'night'
    mount.dataset.theme = isNight ? 'tokyo-night' : 'paper'
  }
  syncTheme()

  const updateStatus = (md: string, isSource: boolean) => {
    if (statusChars) statusChars.textContent = `${md.length} 字符`
    if (statusMode) statusMode.textContent = isSource ? '源码模式' : '所见即所得'
    btnWysiwyg?.classList.toggle('on', !isSource)
    btnSource?.classList.toggle('on', isSource)
  }

  const editor = new Editor({
    element: mount,
    value: docState.get(activeId) ?? '',
    locale: 'zh-CN',
    layout: 'desktop',
    toolbarPlacement: 'top',
    toolbar: true,
    outline: false,
    toolbarSticky: false,
    plugins: [createMermaidPlugin({ locale: 'zh-CN', toolbar: false }) as unknown as V5mdPlugin],
    onChange(md) {
      docState.set(activeId, md)
      updateStatus(md, editor.isSourceMode())
    },
  })

  updateStatus(editor.getMarkdown(), false)

  const switchDoc = (id: string) => {
    if (id === activeId || !docState.has(id)) return
    docState.set(activeId, editor.getMarkdown())
    activeId = id
    editor.setMarkdown(docState.get(id) ?? '')
    document.querySelectorAll<HTMLElement>('[data-sample-doc]').forEach((el) => {
      el.classList.toggle('active', el.dataset.sampleDoc === id)
    })
    updateStatus(editor.getMarkdown(), editor.isSourceMode())
  }

  document.querySelectorAll<HTMLElement>('[data-sample-doc]').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.sampleDoc) switchDoc(el.dataset.sampleDoc)
    })
  })

  btnWysiwyg?.addEventListener('click', () => {
    editor.setSourceMode(false)
    updateStatus(editor.getMarkdown(), false)
  })

  btnSource?.addEventListener('click', () => {
    editor.setSourceMode(true)
    updateStatus(editor.getMarkdown(), true)
  })

  const observer = new MutationObserver(syncTheme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
}
