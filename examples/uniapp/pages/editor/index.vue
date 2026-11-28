<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  BRIDGE_PROTOCOL_VERSION,
  DEFAULT_MARKDOWN,
  INITIAL_SELECTION_STATE,
  buildEvalBridgeCall,
  isBridgeMessage,
  normalizeSelectionState,
  type BridgeMessage,
  type SelectionToolbarState,
} from '../../utils/v5mdBridge'

declare const uni: {
  chooseImage: (options: {
    count?: number
    sourceType?: string[]
    success?: (res: { tempFilePaths: string[] }) => void
    fail?: () => void
  }) => void
  setClipboardData: (options: { data: string; success?: () => void }) => void
  vibrateShort: (options?: { type?: string }) => void
  showActionSheet: (options: { itemList: string[]; success?: (res: { tapIndex: number }) => void }) => void
  getFileSystemManager?: () => {
    readFile: (options: {
      filePath: string
      encoding: string
      success?: (res: { data: string }) => void
      fail?: () => void
    }) => void
  }
}

declare const plus:
  | {
      runtime?: { openURL?: (url: string) => void }
      io?: {
        PRIVATE_DOC?: number
        requestFileSystem?: (type: number, callback: (fs: unknown) => void) => void
      }
      share?: {
        sendWithSystem?: (msg: { type?: string; content?: string; pictures?: string[] }) => void
      }
    }
  | undefined

const THEMES = ['paper', 'github', 'nord', 'tokyo-night', 'catppuccin'] as const
const WEBVIEW_SRC = '/hybrid/html/v5md/embed.html'

const selectionState = ref<SelectionToolbarState>({ ...INITIAL_SELECTION_STATE })
const editable = ref(true)
const themeIndex = ref(0)
const forceFormatBar = ref(false)
const requestSeq = ref(0)

const showTableBar = computed(() => selectionState.value.inTable && !forceFormatBar.value)
const showImageBar = computed(
  () => selectionState.value.inImage && !selectionState.value.inTable && !forceFormatBar.value,
)

watch(
  () => [selectionState.value.inTable, selectionState.value.inImage],
  ([inTable, inImage]) => {
    if (!inTable && !inImage) forceFormatBar.value = false
  },
)

interface AppWebviewHandle {
  evalJS: (script: string) => void
}

function getAppWebview(): AppWebviewHandle | null {
  const instance = getCurrentInstance()
  const proxy = instance?.proxy as {
    $scope?: { $getAppWebview?: () => { children?: () => AppWebviewHandle[] } }
  } | null
  const current = proxy?.$scope?.$getAppWebview?.()
  const child = current?.children?.()?.[0]
  return child ?? null
}

function postToWeb(message: BridgeMessage) {
  const appWebview = getAppWebview()
  if (appWebview) {
    appWebview.evalJS(buildEvalBridgeCall(message))
    return
  }
  if (typeof window !== 'undefined') {
    const iframe = document.querySelector<HTMLIFrameElement>('iframe')
    iframe?.contentWindow?.postMessage(message, '*')
  }
}

function sendRequest(method: string, params?: Record<string, unknown>) {
  requestSeq.value += 1
  postToWeb({
    v: BRIDGE_PROTOCOL_VERSION,
    kind: 'request',
    id: `uni-${requestSeq.value}`,
    method,
    ...(params ? { params } : {}),
  })
}

function sendResponse(id: string, result: Record<string, unknown>) {
  postToWeb({
    v: BRIDGE_PROTOCOL_VERSION,
    kind: 'response',
    id,
    ok: true,
    result,
  })
}

function sendErrorResponse(id: string, error: string) {
  postToWeb({
    v: BRIDGE_PROTOCOL_VERSION,
    kind: 'response',
    id,
    ok: false,
    error,
  })
}

function pickImageAsDataUrl(id: string) {
  uni.chooseImage({
    count: 1,
    sourceType: ['album', 'camera'],
    success: (res) => {
      const filePath = res.tempFilePaths?.[0]
      if (!filePath) {
        sendErrorResponse(id, 'Cancelled')
        return
      }
      const fs = uni.getFileSystemManager?.()
      if (fs) {
        fs.readFile({
          filePath,
          encoding: 'base64',
          success: (fileRes) => {
            sendResponse(id, {
              url: `data:image/jpeg;base64,${fileRes.data}`,
              alt: 'photo',
            })
          },
          fail: () => sendResponse(id, { url: filePath, alt: 'photo' }),
        })
      } else {
        sendResponse(id, { url: filePath, alt: 'photo' })
      }
    },
    fail: () => sendErrorResponse(id, 'Cancelled'),
  })
}

function handleNativeRequest(id: string, method: string, params: Record<string, unknown>) {
  switch (method) {
    case 'native.pickImage':
      pickImageAsDataUrl(id)
      break
    case 'native.openLink': {
      const url = typeof params.url === 'string' ? params.url : ''
      if (url) {
        if (typeof plus !== 'undefined' && plus?.runtime?.openURL) {
          plus.runtime.openURL(url)
        } else if (typeof window !== 'undefined') {
          window.open(url, '_blank', 'noopener')
        }
      }
      sendResponse(id, { ok: true })
      break
    }
    case 'native.copy': {
      const text = typeof params.text === 'string' ? params.text : ''
      uni.setClipboardData({
        data: text,
        success: () => sendResponse(id, { copied: true }),
      })
      break
    }
    case 'native.exportFile': {
      const fileName = typeof params.fileName === 'string' ? params.fileName : 'v5md-note.txt'
      if (typeof plus !== 'undefined' && plus?.share?.sendWithSystem) {
        plus.share.sendWithSystem({ type: 'text', content: fileName })
      }
      sendResponse(id, { ok: true })
      break
    }
    default:
      sendErrorResponse(id, `Unsupported method: ${method}`)
  }
}

function handleIncomingMessage(raw: unknown) {
  if (!isBridgeMessage(raw)) return
  if (raw.kind === 'event') {
    switch (raw.event) {
      case 'event.ready':
        sendRequest('editor.init', {
          value: DEFAULT_MARKDOWN,
          theme: THEMES[themeIndex.value],
          locale: 'zh-CN',
          layout: 'mobile',
          toolbar: false,
          outline: false,
        })
        if (raw.payload?.selectionState) {
          selectionState.value = normalizeSelectionState(raw.payload.selectionState)
        }
        break
      case 'event.selectionState':
        selectionState.value = normalizeSelectionState(raw.payload)
        break
      case 'event.haptic':
        uni.vibrateShort({ type: 'light' })
        break
      default:
        break
    }
  } else if (raw.kind === 'request') {
    handleNativeRequest(raw.id, raw.method, raw.params ?? {})
  }
}

function onWebMessage(event: { detail?: { data?: unknown[] } }) {
  const items = event.detail?.data
  if (!Array.isArray(items)) return
  for (const item of items) {
    handleIncomingMessage(item)
  }
}

function onWindowMessage(event: MessageEvent) {
  handleIncomingMessage(event.data)
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('message', onWindowMessage)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('message', onWindowMessage)
  }
})

function toggleEditable() {
  editable.value = !editable.value
  sendRequest('editor.setEditable', { editable: editable.value })
}

function openThemeSheet() {
  uni.showActionSheet({
    itemList: [...THEMES],
    success: ({ tapIndex }) => {
      themeIndex.value = tapIndex
      sendRequest('editor.setTheme', { theme: THEMES[tapIndex] })
    },
  })
}

function openExportSheet() {
  const kinds = ['markdown', 'html', 'pdf'] as const
  uni.showActionSheet({
    itemList: ['Markdown', 'HTML', 'PDF'],
    success: ({ tapIndex }) => {
      sendRequest('editor.exportFile', { kind: kinds[tapIndex], fileName: 'v5md-note' })
    },
  })
}
</script>

<template>
  <view class="page">
    <view class="header">
      <view class="header-group">
        <button
          class="icon-btn"
          :disabled="!selectionState.canUndo"
          aria-label="Undo"
          @click="sendRequest('editor.undo')"
        >
          ↶
        </button>
        <button
          class="icon-btn"
          :disabled="!selectionState.canRedo"
          aria-label="Redo"
          @click="sendRequest('editor.redo')"
        >
          ↷
        </button>
      </view>
      <view class="header-group">
        <button class="icon-btn" aria-label="Outline" @click="sendRequest('editor.toggleOutline')">☰</button>
        <button class="icon-btn" aria-label="Find" @click="sendRequest('editor.openFind')">⌕</button>
        <button class="icon-btn" :aria-label="editable ? 'Preview' : 'Edit'" @click="toggleEditable">
          {{ editable ? '👁' : '✎' }}
        </button>
        <button class="icon-btn" aria-label="Theme" @click="openThemeSheet">◐</button>
        <button class="icon-btn" aria-label="Export" @click="openExportSheet">↑</button>
      </view>
    </view>

    <view class="webview-wrap">
      <web-view :src="WEBVIEW_SRC" @message="onWebMessage" />
    </view>

    <scroll-view v-if="editable" scroll-x class="toolbar">
      <view class="toolbar-row">
        <template v-if="showTableBar">
          <button class="tool-btn" aria-label="Format toolbar" @click="forceFormatBar = true">Aa</button>
          <button
            class="tool-btn"
            aria-label="Insert row below"
            @click="sendRequest('editor.runTableCommand', { command: 'insertRowBelow' })"
          >
            +Row
          </button>
          <button
            class="tool-btn"
            aria-label="Delete row"
            @click="sendRequest('editor.runTableCommand', { command: 'deleteRow' })"
          >
            -Row
          </button>
          <button
            class="tool-btn"
            aria-label="Insert column right"
            @click="sendRequest('editor.runTableCommand', { command: 'insertColumnRight' })"
          >
            +Col
          </button>
          <button
            class="tool-btn"
            aria-label="Delete column"
            @click="sendRequest('editor.runTableCommand', { command: 'deleteColumn' })"
          >
            -Col
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.tableAlign === 'left' }"
            aria-label="Align left"
            @click="sendRequest('editor.runTableCommand', { command: 'alignLeft' })"
          >
            Left
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.tableAlign === 'center' }"
            aria-label="Align center"
            @click="sendRequest('editor.runTableCommand', { command: 'alignCenter' })"
          >
            Center
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.tableAlign === 'right' }"
            aria-label="Align right"
            @click="sendRequest('editor.runTableCommand', { command: 'alignRight' })"
          >
            Right
          </button>
          <button
            class="tool-btn"
            aria-label="Delete table"
            @click="sendRequest('editor.runTableCommand', { command: 'deleteTable' })"
          >
            Del
          </button>
        </template>

        <template v-else-if="showImageBar">
          <button class="tool-btn" aria-label="Format toolbar" @click="forceFormatBar = true">Aa</button>
          <button
            class="tool-btn"
            aria-label="50 percent width"
            @click="sendRequest('editor.resizeImage', { percent: 50 })"
          >
            50%
          </button>
          <button
            class="tool-btn"
            aria-label="75 percent width"
            @click="sendRequest('editor.resizeImage', { percent: 75 })"
          >
            75%
          </button>
          <button
            class="tool-btn"
            aria-label="100 percent width"
            @click="sendRequest('editor.resizeImage', { percent: 100 })"
          >
            100%
          </button>
        </template>

        <template v-else>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('bold') }"
            aria-label="Bold"
            @click="sendRequest('editor.execCommand', { command: 'bold' })"
          >
            B
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('italic') }"
            aria-label="Italic"
            @click="sendRequest('editor.execCommand', { command: 'italic' })"
          >
            I
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('inlineCode') }"
            aria-label="Inline code"
            @click="sendRequest('editor.execCommand', { command: 'inlineCode' })"
          >
            &lt;/&gt;
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.headingLevel === 1 }"
            aria-label="Heading 1"
            @click="sendRequest('editor.execCommand', { command: 'heading1' })"
          >
            H1
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.headingLevel === 2 }"
            aria-label="Heading 2"
            @click="sendRequest('editor.execCommand', { command: 'heading2' })"
          >
            H2
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.headingLevel === 3 }"
            aria-label="Heading 3"
            @click="sendRequest('editor.execCommand', { command: 'heading3' })"
          >
            H3
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('bulletList') }"
            aria-label="Bullet list"
            @click="sendRequest('editor.execCommand', { command: 'bulletList' })"
          >
            •
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('orderedList') }"
            aria-label="Ordered list"
            @click="sendRequest('editor.execCommand', { command: 'orderedList' })"
          >
            1.
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('taskList') }"
            aria-label="Task list"
            @click="sendRequest('editor.execCommand', { command: 'taskList' })"
          >
            ☑
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('quote') }"
            aria-label="Quote"
            @click="sendRequest('editor.execCommand', { command: 'quote' })"
          >
            ❝
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('link') }"
            aria-label="Link"
            @click="sendRequest('editor.execCommand', { command: 'link' })"
          >
            Link
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.inTable }"
            aria-label="Insert table"
            @click="sendRequest('editor.execCommand', { command: 'table' })"
          >
            Tbl
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.inImage }"
            aria-label="Insert image"
            @click="sendRequest('editor.execCommand', { command: 'image' })"
          >
            Img
          </button>
          <button
            class="tool-btn"
            :class="{ active: selectionState.formats.includes('code') }"
            aria-label="Code block"
            @click="sendRequest('editor.execCommand', { command: 'code' })"
          >
            {}
          </button>
        </template>
      </view>
    </scroll-view>
  </view>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  padding-top: var(--status-bar-height);
  box-sizing: border-box;
  background-color: #ffffff;
}

.header {
  height: 44px;
  padding: 0 10px;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #e4e4e7;
}

.header-group {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
}

.icon-btn {
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  margin: 0;
  border-radius: 8px;
  background: transparent;
  border: none;
  font-size: 16px;
  line-height: 34px;
  color: #18181b;
}

.icon-btn[disabled] {
  opacity: 0.35;
}

.webview-wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}

.toolbar {
  width: 100%;
  border-top: 1px solid #e4e4e7;
  background-color: #fafafa;
  padding-bottom: env(safe-area-inset-bottom);
  white-space: nowrap;
}

.toolbar-row {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  padding: 6px 10px;
  gap: 6px;
}

.tool-btn {
  min-width: 36px;
  height: 32px;
  padding: 0 10px;
  margin: 0;
  border-radius: 8px;
  background: transparent;
  border: none;
  font-size: 13px;
  font-weight: 600;
  line-height: 32px;
  color: #18181b;
}

.tool-btn.active {
  color: #4f46e5;
  background-color: rgba(79, 70, 229, 0.14);
}
</style>
