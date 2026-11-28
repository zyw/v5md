import '@v5md/view/theme.css'
import './style.css'
import { mountBridge } from '@v5md/bridge'
import { createExportPlugin } from '@v5md/plugin-export'
import type { SelectionToolbarState } from '@v5md/view'
import { createCapacitorBridgeHost } from './capacitorBridge'

const DEFAULT_MARKDOWN =
  '# v5md for Capacitor\n\n在 Capacitor 原生壳中直接挂载 `@v5md/view` 与 `@v5md/bridge`。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n'

const THEMES = ['paper', 'github', 'nord', 'tokyo-night', 'catppuccin'] as const

const app = document.querySelector<HTMLElement>('#app')
if (app) {
  app.innerHTML = `
    <div class="cap-shell">
      <header class="cap-header">
        <div class="cap-group">
          <button type="button" data-action="undo" aria-label="Undo">↶</button>
          <button type="button" data-action="redo" aria-label="Redo">↷</button>
        </div>
        <div class="cap-group">
          <button type="button" data-action="outline" aria-label="Outline">☰</button>
          <button type="button" data-action="find" aria-label="Find">⌕</button>
          <button type="button" data-action="editable" aria-label="Preview">👁</button>
          <button type="button" data-action="theme" aria-label="Switch theme">◐</button>
          <button type="button" data-action="export" aria-label="Export PDF">↑</button>
        </div>
      </header>
      <main id="editor-host" class="cap-editor"></main>
      <footer id="toolbar" class="cap-toolbar" role="toolbar" aria-label="Formatting"></footer>
    </div>
  `

  const editorHost = app.querySelector<HTMLElement>('#editor-host')!
  const toolbarEl = app.querySelector<HTMLElement>('#toolbar')!
  const undoBtn = app.querySelector<HTMLButtonElement>('[data-action="undo"]')!
  const redoBtn = app.querySelector<HTMLButtonElement>('[data-action="redo"]')!
  const editableBtn = app.querySelector<HTMLButtonElement>('[data-action="editable"]')!

  const host = createCapacitorBridgeHost()
  let editable = true
  let themeIndex = 0
  let forceFormatBar = false
  let currentState: SelectionToolbarState = {
    selection: { anchor: 0, head: 0 },
    formats: [],
    headingLevel: null,
    inTable: false,
    inImage: false,
    tableAlign: null,
    canUndo: false,
    canRedo: false,
    editable: true,
    sourceMode: false,
    focused: false,
    cursorRect: null,
  }

  const bridge = mountBridge({
    element: editorHost,
    transport: host.transport,
    editorOptions: {
      value: DEFAULT_MARKDOWN,
      locale: 'zh-CN',
      theme: THEMES[themeIndex],
    },
  })

  bridge.getEditor().use(
    createExportPlugin({
      locale: 'zh-CN',
      onSaveFile: bridge.createExportSaveHandler(),
    }),
  )

  function renderToolbar(state: SelectionToolbarState) {
    if (!state.inTable && !state.inImage) forceFormatBar = false
    toolbarEl.hidden = !editable
    undoBtn.disabled = !state.canUndo
    redoBtn.disabled = !state.canRedo

    const showTableBar = state.inTable && !forceFormatBar
    const showImageBar = state.inImage && !state.inTable && !forceFormatBar

    const buttons: Array<{ label: string; aria: string; active?: boolean; onClick: () => void }> = showTableBar
      ? [
          {
            label: 'Aa',
            aria: 'Format toolbar',
            onClick: () => {
              forceFormatBar = true
              renderToolbar(currentState)
            },
          },
          {
            label: '+Row',
            aria: 'Insert row below',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'insertRowBelow' }),
          },
          {
            label: '-Row',
            aria: 'Delete row',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'deleteRow' }),
          },
          {
            label: '+Col',
            aria: 'Insert column right',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'insertColumnRight' }),
          },
          {
            label: '-Col',
            aria: 'Delete column',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'deleteColumn' }),
          },
          {
            label: 'Left',
            aria: 'Align left',
            active: state.tableAlign === 'left',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'alignLeft' }),
          },
          {
            label: 'Center',
            aria: 'Align center',
            active: state.tableAlign === 'center',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'alignCenter' }),
          },
          {
            label: 'Right',
            aria: 'Align right',
            active: state.tableAlign === 'right',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'alignRight' }),
          },
          {
            label: 'Del',
            aria: 'Delete table',
            onClick: () => host.sendCommand('editor.runTableCommand', { command: 'deleteTable' }),
          },
        ]
      : showImageBar
        ? [
            {
              label: 'Aa',
              aria: 'Format toolbar',
              onClick: () => {
                forceFormatBar = true
                renderToolbar(currentState)
              },
            },
            {
              label: '50%',
              aria: '50 percent width',
              onClick: () => host.sendCommand('editor.resizeImage', { percent: 50 }),
            },
            {
              label: '75%',
              aria: '75 percent width',
              onClick: () => host.sendCommand('editor.resizeImage', { percent: 75 }),
            },
            {
              label: '100%',
              aria: '100 percent width',
              onClick: () => host.sendCommand('editor.resizeImage', { percent: 100 }),
            },
          ]
        : [
            {
              label: 'B',
              aria: 'Bold',
              active: state.formats.includes('bold'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'bold' }),
            },
            {
              label: 'I',
              aria: 'Italic',
              active: state.formats.includes('italic'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'italic' }),
            },
            {
              label: '</>',
              aria: 'Inline code',
              active: state.formats.includes('inlineCode'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'inlineCode' }),
            },
            {
              label: 'H1',
              aria: 'Heading 1',
              active: state.headingLevel === 1,
              onClick: () => host.sendCommand('editor.execCommand', { command: 'heading1' }),
            },
            {
              label: 'H2',
              aria: 'Heading 2',
              active: state.headingLevel === 2,
              onClick: () => host.sendCommand('editor.execCommand', { command: 'heading2' }),
            },
            {
              label: 'H3',
              aria: 'Heading 3',
              active: state.headingLevel === 3,
              onClick: () => host.sendCommand('editor.execCommand', { command: 'heading3' }),
            },
            {
              label: '•',
              aria: 'Bullet list',
              active: state.formats.includes('bulletList'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'bulletList' }),
            },
            {
              label: '1.',
              aria: 'Ordered list',
              active: state.formats.includes('orderedList'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'orderedList' }),
            },
            {
              label: '☑',
              aria: 'Task list',
              active: state.formats.includes('taskList'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'taskList' }),
            },
            {
              label: '❝',
              aria: 'Quote',
              active: state.formats.includes('quote'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'quote' }),
            },
            {
              label: 'Link',
              aria: 'Link',
              active: state.formats.includes('link'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'link' }),
            },
            {
              label: 'Tbl',
              aria: 'Insert table',
              active: state.inTable,
              onClick: () => host.sendCommand('editor.execCommand', { command: 'table' }),
            },
            {
              label: 'Img',
              aria: 'Insert image',
              active: state.inImage,
              onClick: () => host.sendCommand('editor.execCommand', { command: 'image' }),
            },
            {
              label: '{}',
              aria: 'Code block',
              active: state.formats.includes('code'),
              onClick: () => host.sendCommand('editor.execCommand', { command: 'code' }),
            },
          ]

    toolbarEl.replaceChildren(
      ...buttons.map((item) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = item.active ? 'cap-tool active' : 'cap-tool'
        button.textContent = item.label
        button.setAttribute('aria-label', item.aria)
        button.setAttribute('aria-pressed', String(Boolean(item.active)))
        button.addEventListener('pointerdown', (e) => e.preventDefault())
        button.addEventListener('click', item.onClick)
        return button
      }),
    )
  }

  host.onSelectionState((state) => {
    currentState = state
    renderToolbar(state)
  })

  app.querySelector('[data-action="undo"]')!.addEventListener('click', () => host.sendCommand('editor.undo'))
  app.querySelector('[data-action="redo"]')!.addEventListener('click', () => host.sendCommand('editor.redo'))
  app
    .querySelector('[data-action="outline"]')!
    .addEventListener('click', () => host.sendCommand('editor.toggleOutline'))
  app.querySelector('[data-action="find"]')!.addEventListener('click', () => host.sendCommand('editor.openFind'))
  app.querySelector('[data-action="editable"]')!.addEventListener('click', () => {
    editable = !editable
    editableBtn.textContent = editable ? '👁' : '✎'
    editableBtn.setAttribute('aria-label', editable ? 'Preview' : 'Edit')
    host.sendCommand('editor.setEditable', { editable })
    renderToolbar(currentState)
  })
  app.querySelector('[data-action="theme"]')!.addEventListener('click', () => {
    themeIndex = (themeIndex + 1) % THEMES.length
    host.sendCommand('editor.setTheme', { theme: THEMES[themeIndex] })
  })
  app.querySelector('[data-action="export"]')!.addEventListener('click', () => {
    host.sendCommand('editor.exportFile', { kind: 'pdf', fileName: 'v5md-note' })
  })

  renderToolbar(currentState)
}
