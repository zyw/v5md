<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import {
  BRIDGE_PROTOCOL_VERSION,
  mountBridge,
  type BridgeMessage,
  type BridgeTransport,
  type V5mdBridge,
} from '@v5md/bridge'
import { getMessages, type SelectionToolbarState } from '@v5md/view'
import { createEchartsPlugin } from '@v5md/plugin-echarts'
import { createMermaidPlugin } from '@v5md/plugin-mermaid'
import { createMindmapPlugin } from '@v5md/plugin-mindmap'
import { createTypographyPlugin, type TypographyApi } from '@v5md/plugin-typography'
import { createVideoPlugin } from '@v5md/plugin-video'
import {
  detectPlaygroundLocale,
  playgroundCopy,
  PLAYGROUND_THEME_GROUPS,
  type PlaygroundLocale,
  type PlaygroundThemeId,
} from '@v5md/playground-ui'
import '@v5md/view/theme.css'

const locale = ref<PlaygroundLocale>(detectPlaygroundLocale())
const copy = computed(() => playgroundCopy(locale.value))
const messages = computed(() => getMessages(locale.value))

const editorMountEl = ref<HTMLElement | null>(null)
const fileInputEl = ref<HTMLInputElement | null>(null)
const settingsEl = ref<HTMLElement | null>(null)

const bridge = shallowRef<V5mdBridge | null>(null)
const typography = shallowRef<TypographyApi | null>(null)

const markdown = ref(copy.value.sample)
const theme = ref<PlaygroundThemeId>('paper')
const fontSize = ref(16)
const preview = ref(false)
const sourceMode = ref(false)
const outlineOpen = ref(false)
const settingsOpen = ref(false)
const blockSheetOpen = ref(false)
const forceFormatBar = ref(false)
const barCollapsed = ref(false)
const selectionState = ref<SelectionToolbarState>({
  selection: { anchor: 0, head: 0 },
  formats: [],
  headingLevel: null,
  inTable: false,
  tableAlign: null,
  canUndo: false,
  canRedo: false,
  editable: true,
  sourceMode: false,
  focused: false,
  cursorRect: null,
})

const themeGroups = PLAYGROUND_THEME_GROUPS
const showTableBar = computed(() => selectionState.value.inTable && !forceFormatBar.value)
const showImageBar = computed(
  () => selectionState.value.inImage && !selectionState.value.inTable && !forceFormatBar.value,
)

const BLOCK_ACTIONS = [
  'up',
  'down',
  'before',
  'after',
  'paragraph',
  'heading1',
  'heading2',
  'heading3',
  'bulletList',
  'orderedList',
  'taskList',
  'quote',
  'delete',
] as const

let rpcSeq = 0
const nativeHandlers = new Set<(msg: BridgeMessage) => void>()
const webHandlers = new Set<(msg: BridgeMessage) => void>()
const pendingNativeRequests = new Map<string, (result: unknown) => void>()

function createLoopbackTransport(): BridgeTransport {
  return {
    platform: 'custom',
    post(message) {
      queueMicrotask(() => {
        for (const handler of nativeHandlers) handler(message)
      })
    },
    subscribe(handler) {
      webHandlers.add(handler)
      return () => {
        webHandlers.delete(handler)
      }
    },
  }
}

function postToWeb(message: BridgeMessage) {
  for (const handler of webHandlers) handler(message)
}

function sendBridgeRequest<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
  const id = `host_${++rpcSeq}`
  return new Promise<T>((resolve) => {
    pendingNativeRequests.set(id, resolve as (result: unknown) => void)
    postToWeb({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id,
      method,
      ...(params ? { params } : {}),
    })
  })
}

let pendingImageRequestId: string | null = null
let pendingImageInsertFromBar = false

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    if (pendingImageRequestId) {
      postToWeb({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: pendingImageRequestId,
        ok: false,
        error: 'cancelled',
      })
      pendingImageRequestId = null
    }
    pendingImageInsertFromBar = false
    return
  }
  const url = await readFileAsDataUrl(file)
  const alt = file.name.replace(/\.[^.]+$/, '')
  if (pendingImageRequestId) {
    postToWeb({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'response',
      id: pendingImageRequestId,
      ok: true,
      result: { url, alt },
    })
    pendingImageRequestId = null
  } else if (pendingImageInsertFromBar) {
    pendingImageInsertFromBar = false
    await sendBridgeRequest('editor.insertImage', { url, alt })
  }
}

function handleNativeInbound(message: BridgeMessage) {
  if (message.kind === 'response') {
    const resolver = pendingNativeRequests.get(message.id)
    if (!resolver) return
    pendingNativeRequests.delete(message.id)
    resolver(message.result)
    return
  }
  if (message.kind === 'event') {
    if (message.event === 'event.change') {
      const payload = message.payload as { markdown?: string } | undefined
      if (typeof payload?.markdown === 'string') markdown.value = payload.markdown
    } else if (message.event === 'event.selectionState') {
      const next = message.payload as SelectionToolbarState | undefined
      if (next) {
        const wasFocused = selectionState.value.focused
        selectionState.value = next
        if (!wasFocused && next.focused) barCollapsed.value = false
        if (!next.inTable && !next.inImage) forceFormatBar.value = false
      }
      outlineOpen.value = bridge.value?.getEditor().isOutlineVisible() ?? false
    }
    return
  }
  if (message.kind === 'request') {
    if (message.method === 'native.pickImage') {
      pendingImageRequestId = message.id
      fileInputEl.value?.click()
    } else if (message.method === 'native.openLink') {
      const url = String(message.params?.url ?? '')
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
      postToWeb({ v: BRIDGE_PROTOCOL_VERSION, kind: 'response', id: message.id, ok: true, result: { ok: true } })
    } else if (message.method === 'native.copy') {
      const text = String(message.params?.text ?? '')
      void navigator.clipboard?.writeText?.(text).catch(() => undefined)
      postToWeb({ v: BRIDGE_PROTOCOL_VERSION, kind: 'response', id: message.id, ok: true, result: { copied: true } })
    }
  }
}

function mountEditor() {
  if (!editorMountEl.value) return
  bridge.value?.destroy()
  bridge.value = null
  typography.value = null

  const lang = locale.value
  const instance = mountBridge({
    element: editorMountEl.value,
    transport: createLoopbackTransport(),
    changeDebounceMs: 80,
    editorOptions: {
      value: markdown.value,
      locale: lang,
      theme: theme.value,
      placeholder: copy.value.placeholder,
      editable: !preview.value,
      layout: 'mobile',
      toolbar: false,
      toolbarPlacement: 'none',
      outline: outlineOpen.value,
      plugins: [
        createTypographyPlugin({ defaultSize: fontSize.value }),
        createMermaidPlugin({ locale: lang }),
        createMindmapPlugin({ locale: lang }),
        createEchartsPlugin({ locale: lang }),
        createVideoPlugin({ locale: lang }),
      ],
    },
  })
  bridge.value = instance
  const editor = instance.getEditor()
  typography.value = editor.getPlugin<TypographyApi>('typography')?.api ?? null
  editor.setSourceMode(sourceMode.value)
  selectionState.value = editor.getSelectionState()
}

watch(locale, (next) => {
  markdown.value = playgroundCopy(next).sample
  settingsOpen.value = false
  mountEditor()
})

function isFormatActive(id: string): boolean {
  return selectionState.value.formats.includes(id)
}

function execCommand(command: string) {
  void sendBridgeRequest('editor.execCommand', { command })
}

function execTableCommand(command: string) {
  void sendBridgeRequest('editor.runTableCommand', { command })
}

function execImagePreset(percent: 50 | 75 | 100) {
  void sendBridgeRequest('editor.resizeImage', { percent })
}

function execBlockAction(action: string) {
  blockSheetOpen.value = false
  void sendBridgeRequest('editor.runBlockCommand', { action })
}

function triggerImagePick() {
  bridge.value?.getEditor().saveSelection()
  pendingImageInsertFromBar = true
  fileInputEl.value?.click()
}

function dismissKeyboard() {
  barCollapsed.value = true
  blockSheetOpen.value = false
  void sendBridgeRequest('editor.blur')
}

function restoreKeyboard() {
  barCollapsed.value = false
  void sendBridgeRequest('editor.focus')
}

async function toggleOutline() {
  const result = (await sendBridgeRequest<{ visible: boolean }>('editor.toggleOutline')) ?? {
    visible: !outlineOpen.value,
  }
  outlineOpen.value = result.visible
}

function openFind() {
  settingsOpen.value = false
  void sendBridgeRequest('editor.openFind')
}

function togglePreview() {
  preview.value = !preview.value
  if (preview.value && sourceMode.value) {
    sourceMode.value = false
    bridge.value?.getEditor().setSourceMode(false)
  }
  void sendBridgeRequest('editor.setEditable', { editable: !preview.value })
}

function toggleSource() {
  sourceMode.value = !sourceMode.value
  if (sourceMode.value && preview.value) {
    preview.value = false
    void sendBridgeRequest('editor.setEditable', { editable: true })
  }
  bridge.value?.getEditor().setSourceMode(sourceMode.value)
  settingsOpen.value = false
}

function changeFontSize(next: number) {
  const clamped = Math.min(24, Math.max(13, next))
  fontSize.value = clamped
  typography.value?.setFontSize(clamped)
}

function selectTheme(next: PlaygroundThemeId) {
  theme.value = next
  void sendBridgeRequest('editor.setTheme', { theme: next })
}

function setLocale(next: PlaygroundLocale) {
  if (locale.value === next) return
  locale.value = next
}

function onGlobalPointerDown(event: PointerEvent) {
  if (!settingsOpen.value) return
  if (!settingsEl.value?.contains(event.target as Node)) settingsOpen.value = false
}

function onGlobalKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    settingsOpen.value = false
    blockSheetOpen.value = false
  }
}

onMounted(() => {
  nativeHandlers.add(handleNativeInbound)
  mountEditor()
  window.addEventListener('pointerdown', onGlobalPointerDown)
  window.addEventListener('keydown', onGlobalKeyDown)
})

onUnmounted(() => {
  nativeHandlers.delete(handleNativeInbound)
  pendingNativeRequests.clear()
  webHandlers.clear()
  bridge.value?.destroy()
  window.removeEventListener('pointerdown', onGlobalPointerDown)
  window.removeEventListener('keydown', onGlobalKeyDown)
})
</script>

<template>
  <main class="stage">
    <section class="phone-frame" :data-scheme="copy.themeScheme(theme)">
      <header class="app-bar">
        <div class="app-bar-left">
          <img class="app-logo" src="/brand/v5md-symbol-color.svg" alt="v5md" width="22" height="22" />
          <button
            type="button"
            class="icon-btn"
            :aria-label="copy.outline"
            :aria-pressed="outlineOpen"
            @pointerdown.prevent
            @click="toggleOutline"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M4 6h16M4 12h12M4 18h8" />
            </svg>
          </button>
          <button type="button" class="icon-btn" :aria-label="copy.find" @pointerdown.prevent @click="openFind">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4.2 4.2" />
            </svg>
          </button>
        </div>
        <div class="app-bar-right">
          <button
            type="button"
            class="icon-btn"
            :aria-label="preview ? copy.edit : copy.preview"
            :aria-pressed="preview"
            @pointerdown.prevent
            @click="togglePreview"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
              <circle cx="12" cy="12" r="2.8" />
            </svg>
          </button>
          <div ref="settingsEl" class="settings-anchor">
            <button
              type="button"
              class="icon-btn"
              :aria-label="messages.toolbar.more"
              aria-haspopup="menu"
              :aria-expanded="settingsOpen"
              @pointerdown.prevent
              @click="settingsOpen = !settingsOpen"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <circle cx="6" cy="12" r="1.5" class="fill" />
                <circle cx="12" cy="12" r="1.5" class="fill" />
                <circle cx="18" cy="12" r="1.5" class="fill" />
              </svg>
            </button>
            <div v-if="settingsOpen" class="settings-popover" role="menu">
              <div class="popover-row">
                <div class="seg" role="group" :aria-label="copy.langGroup">
                  <button type="button" :aria-pressed="locale === 'zh-CN'" @click="setLocale('zh-CN')">
                    {{ copy.langZh }}
                  </button>
                  <button type="button" :aria-pressed="locale === 'en'" @click="setLocale('en')">
                    {{ copy.langEn }}
                  </button>
                </div>
                <button type="button" class="pill-btn" :aria-pressed="sourceMode" @click="toggleSource">
                  {{ copy.source }}
                </button>
              </div>
              <div class="popover-row" role="group" :aria-label="copy.fontGroup">
                <button type="button" class="pill-btn" :disabled="fontSize <= 13" @click="changeFontSize(fontSize - 1)">
                  A−
                </button>
                <span class="font-val">{{ fontSize }}</span>
                <button type="button" class="pill-btn" :disabled="fontSize >= 24" @click="changeFontSize(fontSize + 1)">
                  A+
                </button>
              </div>
              <div class="theme-list" role="group" :aria-label="copy.themeGroup">
                <template v-for="group in themeGroups" :key="group.scheme">
                  <button
                    v-for="item in group.themes"
                    :key="item.id"
                    type="button"
                    role="menuitemradio"
                    class="theme-item"
                    :aria-checked="theme === item.id"
                    @click="selectTheme(item.id)"
                  >
                    <span class="swatch" :data-scheme="item.scheme" aria-hidden="true"></span>
                    <span>{{ copy.themeLabel(item.id) }}</span>
                  </button>
                </template>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div class="webview-body">
        <div ref="editorMountEl" class="editor-host" />
      </div>

      <footer
        v-if="!preview && !sourceMode && !barCollapsed"
        class="native-bar"
        role="toolbar"
        :aria-label="messages.toolbar.aria"
        @pointerdown.prevent
      >
        <template v-if="showTableBar">
          <div class="native-bar-pin">
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.aria" @click="forceFormatBar = true">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
          </div>
          <div class="native-bar-scroll">
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.insertRowAbove"
              @click="execTableCommand('insertRowAbove')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M8 12.5V4.5M5.2 7.2 8 4.4l2.8 2.8" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.insertRowBelow"
              @click="execTableCommand('insertRowBelow')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M8 3.5v8M5.2 8.8 8 11.6l2.8-2.8" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.deleteRow"
              @click="execTableCommand('deleteRow')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M3.5 8h9" /></svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.insertColumnLeft"
              @click="execTableCommand('insertColumnLeft')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M12 3.2v9.6M8.2 8H3.2M5.4 5.6 3.2 8l2.2 2.4" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.insertColumnRight"
              @click="execTableCommand('insertColumnRight')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M4 3.2v9.6M7.8 8h5M10.6 5.6 12.8 8l-2.2 2.4" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.deleteColumn"
              @click="execTableCommand('deleteColumn')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <circle cx="8" cy="8" r="5.2" />
                <path d="M5.4 8h5.2" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.alignLeft"
              :aria-pressed="selectionState.tableAlign === 'left'"
              @click="execTableCommand('alignLeft')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M3 4h10M3 8h6.5M3 12h10" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.alignCenter"
              :aria-pressed="selectionState.tableAlign === 'center'"
              @click="execTableCommand('alignCenter')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M3 4h10M4.8 8h6.4M3 12h10" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.alignRight"
              :aria-pressed="selectionState.tableAlign === 'right'"
              @click="execTableCommand('alignRight')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <path d="M3 4h10M6.5 8H13M3 12h10" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.table.deleteTable"
              @click="execTableCommand('deleteTable')"
            >
              <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                <rect x="3.1" y="3.1" width="9.8" height="9.8" rx="2" />
                <path d="M6.1 6.1 9.9 9.9M9.9 6.1 6.1 9.9" />
              </svg>
            </button>
          </div>
        </template>

        <template v-else-if="showImageBar">
          <div class="native-bar-pin">
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.aria" @click="forceFormatBar = true">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="m15 6-6 6 6 6" />
              </svg>
            </button>
          </div>
          <div class="native-bar-scroll">
            <button type="button" class="bar-btn bar-btn-text" aria-label="50%" @click="execImagePreset(50)">
              50%
            </button>
            <button type="button" class="bar-btn bar-btn-text" aria-label="75%" @click="execImagePreset(75)">
              75%
            </button>
            <button type="button" class="bar-btn bar-btn-text" aria-label="100%" @click="execImagePreset(100)">
              100%
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.block.delete"
              @click="execBlockAction('delete')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M5 7h14M9.5 7V4.8h5V7M8 7l.7 12h6.6L16 7" />
              </svg>
            </button>
          </div>
        </template>

        <template v-else>
          <div class="native-bar-pin">
            <button
              type="button"
              class="bar-btn"
              :aria-label="copy.undo"
              :disabled="!selectionState.canUndo"
              @click="sendBridgeRequest('editor.undo')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 14 4 9l5-5" />
                <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="copy.redo"
              :disabled="!selectionState.canRedo"
              @click="sendBridgeRequest('editor.redo')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="m15 14 5-5-5-5" />
                <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
              </svg>
            </button>
          </div>

          <div class="native-bar-scroll">
            <button
              v-if="selectionState.inTable"
              type="button"
              class="bar-btn"
              :aria-label="messages.table.aria"
              @click="forceFormatBar = false"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
                <path d="M3.5 9.25h17M3.5 14h17M9.5 4.5v15M14.5 4.5v15" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.heading1"
              :aria-pressed="isFormatActive('heading1')"
              @click="execCommand('heading1')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4.5 6.2v11.6M11.2 6.2v11.6M4.5 12h6.7" />
                <path d="M16.2 10.2v7.6M15.1 11.4c.55-.75 1.25-1.2 2.15-1.2" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.heading2"
              :aria-pressed="isFormatActive('heading2')"
              @click="execCommand('heading2')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4.2 6.2v11.6M10.6 6.2v11.6M4.2 12h6.4" />
                <path d="M14.2 10.5c.35-.85 1.15-1.4 2.2-1.4 1.25 0 2.2.85 2.2 2 0 2.35-4.4 2.55-4.4 5.1H19" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.heading3"
              :aria-pressed="isFormatActive('heading3')"
              @click="execCommand('heading3')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M4.2 6.2v11.6M10.6 6.2v11.6M4.2 12h6.4" />
                <path
                  d="M14.3 10.4c.4-.75 1.15-1.25 2.15-1.25 1.2 0 2.15.8 2.15 1.95 0 .95-.7 1.65-1.7 1.85 1.2.2 2 1 2 2.15 0 1.3-1.05 2.2-2.45 2.2-1.1 0-1.95-.55-2.4-1.35"
                />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.bold"
              :aria-pressed="isFormatActive('bold')"
              @click="execCommand('bold')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M7 5.5h5.2a3.35 3.35 0 0 1 0 6.7H7z" />
                <path d="M7 12.2h5.9a3.55 3.55 0 0 1 0 7.1H7z" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.italic"
              :aria-pressed="isFormatActive('italic')"
              @click="execCommand('italic')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M11.2 5.5h7.1M5.7 18.5h7.1M13.6 5.5 10.4 18.5" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.underline"
              :aria-pressed="isFormatActive('underline')"
              @click="execCommand('underline')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M7 5.5v7.2c0 2.55 1.95 4.35 5 4.35s5-1.8 5-4.35V5.5" />
                <path d="M6.2 19.2h11.6" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.strike"
              :aria-pressed="isFormatActive('strike')"
              @click="execCommand('strike')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M6.5 12h11" />
                <path
                  d="M15.8 8.4c-.55-1.55-1.85-2.4-3.8-2.4-2.35 0-3.85 1.3-3.85 3.15 0 3.7 7.7 1.9 7.7 5.6 0 1.95-1.65 3.3-4.05 3.3-2.15 0-3.65-1-4.2-2.55"
                />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.highlight"
              :aria-pressed="isFormatActive('highlight')"
              @click="execCommand('highlight')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="m10.2 15.4 7.4-7.4a2.05 2.05 0 0 0-2.9-2.9l-7.4 7.4-1.55 4.45Z" />
                <path d="M4.8 19.2h7.4" />
                <path d="m12.4 7.2 4.4 4.4" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.inlineCode"
              :aria-pressed="isFormatActive('inlineCode')"
              @click="execCommand('inlineCode')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 8.2 5.8 12 9 15.8M15 8.2 18.2 12 15 15.8" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.bulletList"
              :aria-pressed="isFormatActive('bulletList')"
              @click="execCommand('bulletList')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <circle class="fill" cx="5" cy="6.5" r="1.25" />
                <circle class="fill" cx="5" cy="12" r="1.25" />
                <circle class="fill" cx="5" cy="17.5" r="1.25" />
                <path d="M9.5 6.5h11M9.5 12h11M9.5 17.5h11" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.orderedList"
              :aria-pressed="isFormatActive('orderedList')"
              @click="execCommand('orderedList')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M10 6.5h10.5M10 12h10.5M10 17.5h10.5" />
                <path d="M4.2 5.4v4.2M4.2 5.4H6" />
                <path d="M3.8 14.8c.5-.9 1.4-1.4 2.4-1.4 1.1 0 2 .75 2 1.8 0 1.65-2.5 2.1-2.5 3.7H8.2" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.taskList"
              :aria-pressed="isFormatActive('taskList')"
              @click="execCommand('taskList')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <rect x="3.5" y="4.5" width="5.8" height="5.8" rx="1.4" />
                <path d="m4.7 7.4 1.35 1.35 2.2-2.35" />
                <path d="M12 7.4h8.5" />
                <rect x="3.5" y="13.7" width="5.8" height="5.8" rx="1.4" />
                <path d="M12 16.6h8.5" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.toolbar.quote"
              :aria-pressed="isFormatActive('quote')"
              @click="execCommand('quote')"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 6.5v11" />
                <path d="M13 8.5h6.5M13 12h5M13 15.5h6.5" />
              </svg>
            </button>
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.code" @click="execCommand('code')">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M8.5 7.5 4.8 12l3.7 4.5M15.5 7.5 19.2 12l-3.7 4.5" />
                <path d="m13.4 6.5-2.8 11" />
              </svg>
            </button>
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.table" @click="execCommand('table')">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
                <path d="M3.5 9.25h17M3.5 14h17M9.5 4.5v15M14.5 4.5v15" />
              </svg>
            </button>
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.image" @click="triggerImagePick">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <rect x="3.5" y="5" width="17" height="14" rx="2" />
                <circle class="fill" cx="8.4" cy="9.4" r="1.4" />
                <path d="m4.2 16.4 4.2-3.7 2.6 2.2 2.5-2.1 6.3 3.9" />
              </svg>
            </button>
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.link" @click="execCommand('link')">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9.4 14.6 14.6 9.4" />
                <path d="M10.2 7.5 11.4 6.3a3.2 3.2 0 0 1 4.5 4.5l-1.2 1.2" />
                <path d="M13.8 16.5 12.6 17.7a3.2 3.2 0 0 1-4.5-4.5l1.2-1.2" />
              </svg>
            </button>
            <button type="button" class="bar-btn" :aria-label="messages.toolbar.rule" @click="execCommand('rule')">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M5 12h14" />
                <path d="M4 10v4M20 10v4" />
              </svg>
            </button>
            <button
              type="button"
              class="bar-btn"
              :aria-label="messages.block.handle"
              :aria-pressed="blockSheetOpen"
              @click="blockSheetOpen = !blockSheetOpen"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <circle class="fill" cx="9" cy="6" r="1.5" />
                <circle class="fill" cx="15" cy="6" r="1.5" />
                <circle class="fill" cx="9" cy="12" r="1.5" />
                <circle class="fill" cx="15" cy="12" r="1.5" />
                <circle class="fill" cx="9" cy="18" r="1.5" />
                <circle class="fill" cx="15" cy="18" r="1.5" />
              </svg>
            </button>
          </div>
        </template>

        <div class="native-bar-pin native-bar-pin-end">
          <button type="button" class="bar-btn" :aria-label="messages.find.close" @click="dismissKeyboard">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </footer>

      <button
        v-else-if="!preview && !sourceMode && barCollapsed"
        type="button"
        class="bar-restore"
        :aria-label="messages.toolbar.aria"
        @pointerdown.prevent
        @click="restoreKeyboard"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="m6 15 6-6 6 6" />
        </svg>
      </button>

      <div v-if="blockSheetOpen" class="sheet-backdrop" @click="blockSheetOpen = false">
        <div class="block-sheet" role="menu" @click.stop>
          <button
            v-for="action in BLOCK_ACTIONS"
            :key="action"
            type="button"
            role="menuitem"
            class="sheet-btn"
            @pointerdown.prevent
            @click="execBlockAction(action)"
          >
            {{ messages.block[action] }}
          </button>
        </div>
      </div>

      <input ref="fileInputEl" type="file" accept="image/*" hidden @change="onFilePicked" />
    </section>
  </main>
</template>

<style>
* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Segoe UI', sans-serif;
  background: #e6ece9;
}

.stage {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: 16px;
}

.phone-frame {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 390px;
  height: min(844px, calc(100dvh - 32px));
  overflow: hidden;
  transform: translateZ(0);
  border: 1px solid rgb(15 23 42 / 12%);
  border-radius: 32px;
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 24px 64px rgb(15 23 42 / 18%);
}

.phone-frame[data-scheme='dark'] {
  background: #161922;
  color: #e2e8f0;
  border-color: rgb(255 255 255 / 12%);
}

.app-bar {
  position: relative;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 0 0 48px;
  height: 48px;
  padding: 0 10px;
  border-bottom: 1px solid rgb(148 163 184 / 22%);
  background: inherit;
}

.app-bar-left,
.app-bar-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.app-logo {
  display: block;
  margin: 0 6px 0 4px;
}

.icon-btn,
.bar-btn {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.bar-btn {
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
}

.bar-btn-text {
  width: auto;
  min-width: 48px;
  padding: 0 10px;
  font-size: 13px;
  font-weight: 600;
}

.icon-btn svg,
.bar-btn svg {
  display: block;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.icon-btn svg .fill,
.bar-btn svg .fill {
  fill: currentColor;
  stroke: none;
}

.icon-btn[aria-pressed='true'],
.bar-btn[aria-pressed='true'] {
  background: rgb(15 118 110 / 14%);
  color: #0f766e;
}

.phone-frame[data-scheme='dark'] .icon-btn[aria-pressed='true'],
.phone-frame[data-scheme='dark'] .bar-btn[aria-pressed='true'] {
  background: rgb(45 212 191 / 18%);
  color: #5eead4;
}

.bar-btn:disabled,
.pill-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.settings-anchor {
  position: relative;
}

.settings-popover {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 45;
  display: grid;
  gap: 8px;
  width: 240px;
  padding: 10px;
  border: 1px solid rgb(148 163 184 / 28%);
  border-radius: 14px;
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 16px 40px rgb(15 23 42 / 20%);
}

.phone-frame[data-scheme='dark'] .settings-popover {
  background: #1e2330;
  color: #e2e8f0;
  border-color: rgb(255 255 255 / 14%);
}

.popover-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 9px;
  background: rgb(148 163 184 / 16%);
}

.seg button,
.pill-btn {
  border: 0;
  border-radius: 7px;
  padding: 6px 10px;
  background: transparent;
  color: inherit;
  font: 500 13px/1 inherit;
  cursor: pointer;
}

.pill-btn {
  background: rgb(148 163 184 / 16%);
}

.seg button[aria-pressed='true'],
.pill-btn[aria-pressed='true'] {
  background: #0f766e;
  color: #ffffff;
}

.font-val {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.theme-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
}

.theme-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.theme-item[aria-checked='true'] {
  background: rgb(15 118 110 / 16%);
  color: #0f766e;
  font-weight: 600;
}

.phone-frame[data-scheme='dark'] .theme-item[aria-checked='true'] {
  background: rgb(45 212 191 / 18%);
  color: #5eead4;
}

.swatch {
  flex: 0 0 10px;
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 1px solid rgb(148 163 184 / 45%);
  background: #f8fafc;
}

.swatch[data-scheme='dark'] {
  background: #1e293b;
}

.webview-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.editor-host,
.editor-host .v5md {
  min-height: 100%;
}

.native-bar {
  position: relative;
  z-index: 30;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  min-height: 48px;
  padding: 2px 4px calc(2px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgb(148 163 184 / 22%);
  background: inherit;
}

.native-bar-pin {
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  padding-right: 2px;
  border-right: 1px solid rgb(148 163 184 / 20%);
}

.native-bar-pin-end {
  padding-right: 0;
  padding-left: 2px;
  border-right: 0;
  border-left: 1px solid rgb(148 163 184 / 20%);
}

.native-bar-scroll {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.native-bar-scroll::-webkit-scrollbar {
  display: none;
}

.bar-restore {
  position: fixed;
  right: 14px;
  bottom: calc(14px + env(safe-area-inset-bottom, 0px));
  z-index: 30;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid rgb(148 163 184 / 28%);
  border-radius: 999px;
  background: #ffffff;
  color: #0f172a;
  box-shadow: 0 8px 24px rgb(15 23 42 / 14%);
  cursor: pointer;
}

.phone-frame[data-scheme='dark'] .bar-restore {
  background: #1e2330;
  color: #e2e8f0;
  border-color: rgb(255 255 255 / 14%);
}

.bar-restore svg {
  display: block;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.85;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.sheet-backdrop {
  position: fixed;
  inset: 0;
  z-index: 42;
  display: flex;
  align-items: flex-end;
  background: rgb(15 23 42 / 32%);
}

.block-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  width: 100%;
  max-height: 55vh;
  overflow-y: auto;
  padding: 14px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  border-radius: 18px 18px 0 0;
  background: #ffffff;
  color: #0f172a;
}

.phone-frame[data-scheme='dark'] .block-sheet {
  background: #1e2330;
  color: #e2e8f0;
}

.sheet-btn {
  min-height: 44px;
  padding: 10px 12px;
  border: 0;
  border-radius: 10px;
  background: rgb(148 163 184 / 12%);
  color: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

@media (max-width: 559px) {
  .stage {
    padding: 0;
  }

  .phone-frame {
    width: 100vw;
    height: 100dvh;
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }

  .app-bar {
    height: calc(48px + env(safe-area-inset-top, 0px));
    padding-top: env(safe-area-inset-top, 0px);
  }
}
</style>
