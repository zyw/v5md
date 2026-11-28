import '@v5md/view/theme.css'
import { mountBridge } from '@v5md/bridge'
import { createEchartsPlugin } from '@v5md/plugin-echarts'
import { createExportPlugin } from '@v5md/plugin-export'
import { createMermaidPlugin } from '@v5md/plugin-mermaid'
import { createMindmapPlugin } from '@v5md/plugin-mindmap'
import { createTypographyPlugin } from '@v5md/plugin-typography'
import { createVideoPlugin } from '@v5md/plugin-video'

const host = document.querySelector<HTMLElement>('#v5md-embed')
if (host) {
  const params = new URLSearchParams(window.location.search)
  const locale = params.get('locale') ?? 'zh-CN'
  const theme = params.get('theme') ?? 'paper'
  const editable = params.get('editable') !== 'false'

  const bridge = mountBridge({
    element: host,
    editorOptions: {
      locale,
      theme,
      editable,
      layout: 'mobile',
      toolbar: false,
      toolbarPlacement: 'none',
      outline: false,
    },
  })

  const editor = bridge.getEditor()
  editor.use(createTypographyPlugin({ defaultSize: 16 }))
  editor.use(createExportPlugin({ locale, onSaveFile: bridge.createExportSaveHandler() }))
  editor.use(createMermaidPlugin({ locale }))
  editor.use(createMindmapPlugin({ locale }))
  editor.use(createEchartsPlugin({ locale }))
  editor.use(createVideoPlugin({ locale }))
}
