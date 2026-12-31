import { webview } from '@kit.ArkWeb'
import { resourceManager } from '@kit.LocalizationKit'

export class V5mdSelectionState {
  formats: string[] = []
  headingLevel: number | null = null
  inTable: boolean = false
  inImage: boolean = false
  tableAlign: string | null = null
  canUndo: boolean = false
  canRedo: boolean = false
  editable: boolean = true
  sourceMode: boolean = false
  focused: boolean = false

  hasFormat(name: string): boolean {
    return this.formats.indexOf(name) !== -1
  }

  static fromRaw(raw?: Record<string, Object>): V5mdSelectionState {
    const state = new V5mdSelectionState()
    if (!raw) {
      return state
    }
    const formats = raw['formats']
    if (Array.isArray(formats)) {
      state.formats = formats.filter((item): item is string => typeof item === 'string')
    }
    const heading = raw['headingLevel']
    state.headingLevel = typeof heading === 'number' ? heading : null
    state.inTable = raw['inTable'] === true
    state.inImage = raw['inImage'] === true
    const align = raw['tableAlign']
    state.tableAlign = typeof align === 'string' ? align : null
    state.canUndo = raw['canUndo'] === true
    state.canRedo = raw['canRedo'] === true
    state.editable = raw['editable'] !== false
    state.sourceMode = raw['sourceMode'] === true
    state.focused = raw['focused'] === true
    return state
  }
}

export interface V5mdExportPayload {
  fileName: string
  mimeType: string
  base64: string
}

export type ImagePickCallback = (url: string | null, alt: string | null) => void

export const V5MD_VIRTUAL_ORIGIN = 'https://v5md.local'
export const V5MD_EMBED_URL = `${V5MD_VIRTUAL_ORIGIN}/embed.html`

export const DEFAULT_MARKDOWN: string =
  '# v5md for HarmonyOS\n\n在鸿蒙设备上所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n'

function getMimeType(path: string): string {
  const lower = path.toLowerCase()
  if (lower.endsWith('.html')) return 'text/html'
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript'
  if (lower.endsWith('.css')) return 'text/css'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.woff2')) return 'font/woff2'
  if (lower.endsWith('.woff')) return 'font/woff'
  if (lower.endsWith('.ttf')) return 'font/ttf'
  if (lower.endsWith('.json')) return 'application/json'
  return 'application/octet-stream'
}

export function createLocalAssetResponse(
  resMgr: resourceManager.ResourceManager,
  requestUrl: string,
): WebResourceResponse | null {
  if (!requestUrl.startsWith(V5MD_VIRTUAL_ORIGIN)) {
    return null
  }
  const withoutOrigin = requestUrl.slice(V5MD_VIRTUAL_ORIGIN.length)
  const cleanPath = withoutOrigin.split('?')[0].split('#')[0].replace(/^\/+/, '')
  const rawfilePath = cleanPath.length > 0 ? `v5md/${cleanPath}` : 'v5md/embed.html'

  try {
    const content = resMgr.getRawFileContentSync(rawfilePath)
    const response = new WebResourceResponse()
    response.setResponseData(content.buffer as ArrayBuffer)
    response.setResponseEncoding('utf-8')
    response.setResponseMimeType(getMimeType(rawfilePath))
    response.setResponseCode(200)
    response.setReasonMessage('OK')
    response.setResponseIsReady(true)
    return response
  } catch {
    return null
  }
}

export class V5mdBridge {
  private controller: webview.WebviewController
  private initialMarkdown: string
  private initialTheme: string
  private initialLocale: string
  private requestSeq: number = 0

  onSelectionState: (state: V5mdSelectionState) => void = () => {}
  onDocumentChanged: (markdown: string | null, dirty: boolean) => void = () => {}
  onKeyboardChanged: (keyboardHeight: number) => void = () => {}
  onHaptic: (style: string) => void = () => {}
  onPickImage: (callback: ImagePickCallback) => void = (cb) => cb(null, null)
  onOpenLink: (url: string) => void = () => {}
  onCopyRichText: (html: string, text: string) => boolean = () => false
  onExportFile: (payload: V5mdExportPayload) => void = () => {}

  constructor(
    controller: webview.WebviewController,
    initialMarkdown: string = DEFAULT_MARKDOWN,
    initialTheme: string = 'paper',
    initialLocale: string = 'zh-CN',
  ) {
    this.controller = controller
    this.initialMarkdown = initialMarkdown
    this.initialTheme = initialTheme
    this.initialLocale = initialLocale
  }

  /** Exposed to Web via ArkWeb javaScriptProxy (`window.V5mdHarmony.postMessage`). */
  postMessage(raw: string): void {
    let parsed: Record<string, Object>
    try {
      parsed = JSON.parse(raw) as Record<string, Object>
    } catch {
      return
    }
    const kind = parsed['kind']
    if (kind === 'event') {
      this.handleEvent(parsed)
    } else if (kind === 'request') {
      this.handleNativeRequest(parsed)
    }
  }

  execCommand(command: string, args?: Object[]): void {
    const params: Record<string, Object> = { 'command': command }
    if (args) {
      params['args'] = args
    }
    this.sendRequest('editor.execCommand', params)
  }

  runTableCommand(command: string): void {
    this.sendRequest('editor.runTableCommand', { 'command': command })
  }

  resizeImage(percent: number): void {
    this.sendRequest('editor.resizeImage', { 'percent': percent })
  }

  undo(): void {
    this.sendRequest('editor.undo')
  }

  redo(): void {
    this.sendRequest('editor.redo')
  }

  toggleOutline(): void {
    this.sendRequest('editor.toggleOutline')
  }

  openFind(): void {
    this.sendRequest('editor.openFind')
  }

  setTheme(theme: string): void {
    this.sendRequest('editor.setTheme', { 'theme': theme })
  }

  setEditable(editable: boolean): void {
    this.sendRequest('editor.setEditable', { 'editable': editable })
  }

  exportFile(kind: string, fileName: string = 'v5md-note'): void {
    this.sendRequest('editor.exportFile', { 'kind': kind, 'fileName': fileName })
  }

  sendRequest(method: string, params?: Record<string, Object>): void {
    this.requestSeq += 1
    const payload: Record<string, Object> = {
      'v': 1,
      'kind': 'request',
      'id': `harmony-${this.requestSeq}`,
      'method': method,
    }
    if (params) {
      payload['params'] = params
    }
    this.postToWeb(payload)
  }

  sendResponse(id: string, result: Record<string, Object>): void {
    this.postToWeb({
      'v': 1,
      'kind': 'response',
      'id': id,
      'ok': true,
      'result': result,
    })
  }

  sendErrorResponse(id: string, error: string): void {
    this.postToWeb({
      'v': 1,
      'kind': 'response',
      'id': id,
      'ok': false,
      'error': error,
    })
  }

  private postToWeb(payload: Record<string, Object>): void {
    const json = JSON.stringify(payload)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')
    try {
      this.controller.runJavaScript(`window.__v5mdBridgeReceive(${json});`)
    } catch {
      // Ignore if WebView is not yet attached
    }
  }

  private handleEvent(msg: Record<string, Object>): void {
    const event = msg['event']
    const payload = msg['payload'] as Record<string, Object> | undefined
    if (event === 'event.ready') {
      this.sendRequest('editor.init', {
        'value': this.initialMarkdown,
        'theme': this.initialTheme,
        'locale': this.initialLocale,
        'layout': 'mobile',
        'toolbar': false,
        'outline': false,
      })
      const initialSel = payload?.['selectionState'] as Record<string, Object> | undefined
      if (initialSel) {
        this.onSelectionState(V5mdSelectionState.fromRaw(initialSel))
      }
      return
    }
    if (event === 'event.change') {
      const md = payload?.['markdown']
      const dirty = payload?.['dirty'] !== false
      this.onDocumentChanged(typeof md === 'string' ? md : null, dirty)
      return
    }
    if (event === 'event.selectionState') {
      this.onSelectionState(V5mdSelectionState.fromRaw(payload))
      return
    }
    if (event === 'event.keyboardChange') {
      const height = payload?.['keyboardHeight']
      this.onKeyboardChanged(typeof height === 'number' ? height : 0)
      return
    }
    if (event === 'event.haptic') {
      const style = payload?.['style']
      this.onHaptic(typeof style === 'string' ? style : 'light')
    }
  }

  private handleNativeRequest(msg: Record<string, Object>): void {
    const id = typeof msg['id'] === 'string' ? msg['id'] : ''
    const method = typeof msg['method'] === 'string' ? msg['method'] : ''
    const params = (msg['params'] as Record<string, Object> | undefined) ?? {}

    if (method === 'native.pickImage') {
      this.onPickImage((url, alt) => {
        if (url && url.length > 0) {
          this.sendResponse(id, { 'url': url, 'alt': alt ?? 'image' })
        } else {
          this.sendErrorResponse(id, 'Cancelled')
        }
      })
      return
    }

    if (method === 'native.openLink') {
      const url = params['url']
      if (typeof url === 'string' && url.length > 0) {
        this.onOpenLink(url)
      }
      this.sendResponse(id, { 'ok': true })
      return
    }

    if (method === 'native.copy') {
      const html = typeof params['html'] === 'string' ? params['html'] : ''
      const text = typeof params['text'] === 'string' ? params['text'] : ''
      const copied = this.onCopyRichText(html, text)
      this.sendResponse(id, { 'copied': copied })
      return
    }

    if (method === 'native.exportFile') {
      const fileName = typeof params['fileName'] === 'string' ? params['fileName'] : 'v5md-note.txt'
      const mimeType = typeof params['mimeType'] === 'string' ? params['mimeType'] : 'application/octet-stream'
      const base64 = typeof params['base64'] === 'string' ? params['base64'] : ''
      this.onExportFile({ fileName, mimeType, base64 })
      this.sendResponse(id, { 'ok': true })
      return
    }

    this.sendErrorResponse(id, `Unsupported method: ${method}`)
  }
}
