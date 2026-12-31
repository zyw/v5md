import type { TableCommand } from '@v5md/core'
import {
  Editor,
  type ContentPadding,
  type EditorLayout,
  type EditorOptions,
  type SelectionToolbarState,
} from '@v5md/view'
import {
  BRIDGE_PROTOCOL_VERSION,
  type BridgeExportPayload,
  type BridgeHapticStyle,
  type BridgeImageResult,
  type BridgeMessage,
  type BridgeRequestMessage,
} from './protocol.js'
import { createAutoTransport, type BridgeTransport } from './transport.js'

export interface MountBridgeOptions {
  element: HTMLElement
  transport?: BridgeTransport
  editorOptions?: Partial<Omit<EditorOptions, 'element'>>
  /** Debounce interval for `event.change`. Defaults to `150` ms. */
  changeDebounceMs?: number
  /** When true, `event.change` sends `{ dirty: true }` instead of the full markdown string. */
  lazyContentSync?: boolean
  /** Timeout for Web -> Native RPC requests (`native.pickImage`, etc.). Defaults to `15000` ms. */
  requestTimeoutMs?: number
}

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export class V5mdBridge {
  private readonly editor: Editor
  private readonly transport: BridgeTransport
  private readonly unsubscribe: () => void
  private readonly pending = new Map<string, PendingRequest>()
  private readonly changeDebounceMs: number
  private readonly requestTimeoutMs: number
  private lazyContentSync: boolean
  private changeTimer: ReturnType<typeof setTimeout> | null = null
  private requestSeq = 0
  private destroyed = false

  constructor(options: MountBridgeOptions) {
    this.transport = options.transport ?? createAutoTransport()
    this.changeDebounceMs = options.changeDebounceMs ?? 150
    this.lazyContentSync = options.lazyContentSync ?? false
    this.requestTimeoutMs = options.requestTimeoutMs ?? 15000

    const userOpts = options.editorOptions ?? {}
    this.editor = new Editor({
      layout: 'mobile',
      toolbar: false,
      toolbarPlacement: 'none',
      outline: false,
      ...userOpts,
      element: options.element,
      onChange: (markdown) => {
        userOpts.onChange?.(markdown)
        this.scheduleChangeEvent(markdown)
      },
      onSelectionStateChange: (state: SelectionToolbarState) => {
        userOpts.onSelectionStateChange?.(state)
        this.emitEvent('event.selectionState', state)
      },
      onViewportChange: (metrics) => {
        userOpts.onViewportChange?.(metrics)
        this.emitEvent('event.keyboardChange', metrics)
      },
      onOpenLink: (url) => {
        if (userOpts.onOpenLink) return userOpts.onOpenLink(url)
        void this.requestNative('native.openLink', { url }).catch((error: unknown) => {
          console.error('[v5md/bridge] native.openLink failed', error)
        })
      },
      onPickImage: () => {
        if (userOpts.onPickImage) return userOpts.onPickImage()
        const saved = this.editor.saveSelection()
        void this.requestNative<BridgeImageResult>('native.pickImage')
          .then((picked) => {
            if (this.destroyed || !picked?.url) return
            this.editor.restoreSavedSelection(saved)
            this.editor.insertImageUrl(picked.url, picked.alt ?? '')
          })
          .catch((error: unknown) => {
            console.error('[v5md/bridge] native.pickImage failed', error)
          })
      },
      onCopy: async (payload) => {
        if (userOpts.onCopy) return userOpts.onCopy(payload)
        try {
          const result = await this.requestNative<{ copied?: boolean }>('native.copy', payload)
          return result?.copied !== false
        } catch {
          return false
        }
      },
    })

    this.unsubscribe = this.transport.subscribe((message) => {
      void this.onMessage(message)
    })

    this.emitEvent('event.ready', {
      platform: this.transport.platform,
      layout: this.editor.getLayout(),
      selectionState: this.editor.getSelectionState(),
    })
  }

  getEditor(): Editor {
    return this.editor
  }

  getTransport(): BridgeTransport {
    return this.transport
  }

  emitHaptic(style: BridgeHapticStyle = 'light'): void {
    this.emitEvent('event.haptic', { style })
  }

  requestExportFile(payload: BridgeExportPayload): Promise<unknown> {
    return this.requestNative('native.exportFile', { ...payload })
  }

  /** Returns an `onSaveFile` handler compatible with `@v5md/plugin-export`. */
  createExportSaveHandler(): (payload: BridgeExportPayload) => Promise<boolean> {
    return async (payload) => {
      await this.requestExportFile({
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        base64: payload.base64,
      })
      return true
    }
  }

  requestNative<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
    if (this.destroyed) return Promise.reject(new Error('v5md bridge has been destroyed'))
    const id = `v5_${++this.requestSeq}`
    const request: BridgeRequestMessage = {
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id,
      method,
      ...(params ? { params } : {}),
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`v5md bridge request "${method}" timed out after ${this.requestTimeoutMs}ms`))
      }, this.requestTimeoutMs)
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      })
      this.transport.post(request)
    })
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    if (this.changeTimer !== null) {
      clearTimeout(this.changeTimer)
      this.changeTimer = null
    }
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer)
      entry.reject(new Error('v5md bridge destroyed'))
      this.pending.delete(id)
    }
    this.unsubscribe()
    this.editor.destroy()
  }

  private emitEvent(event: string, payload?: unknown): void {
    if (this.destroyed) return
    this.transport.post({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'event',
      event,
      ...(payload !== undefined ? { payload } : {}),
    })
  }

  private scheduleChangeEvent(markdown: string): void {
    if (this.changeTimer !== null) clearTimeout(this.changeTimer)
    const flush = () => {
      this.changeTimer = null
      if (this.lazyContentSync) this.emitEvent('event.change', { dirty: true })
      else this.emitEvent('event.change', { markdown, dirty: true })
    }
    if (this.changeDebounceMs <= 0) flush()
    else this.changeTimer = setTimeout(flush, this.changeDebounceMs)
  }

  private async onMessage(message: BridgeMessage): Promise<void> {
    if (this.destroyed) return
    if (message.kind === 'response') {
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      clearTimeout(pending.timer)
      if (message.ok) pending.resolve(message.result)
      else pending.reject(new Error(message.error ?? 'Native bridge request failed'))
      return
    }
    if (message.kind !== 'request') return
    try {
      const result = await this.handleMethod(message.method, message.params ?? {})
      this.transport.post({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: message.id,
        ok: true,
        ...(result !== undefined ? { result } : {}),
      })
    } catch (error) {
      this.transport.post({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: message.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  private async handleMethod(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'editor.init': {
        if (typeof params.theme === 'string') this.editor.setTheme(params.theme)
        if (typeof params.locale === 'string') this.editor.setLocale(params.locale)
        if (typeof params.editable === 'boolean') this.editor.setEditable(params.editable)
        if (typeof params.layout === 'string') this.editor.setLayout(params.layout as EditorLayout)
        if (typeof params.toolbar === 'boolean') this.editor.setToolbarVisible(params.toolbar)
        if (typeof params.outline === 'boolean') this.editor.setOutlineVisible(params.outline)
        if ('contentPadding' in params) {
          this.editor.setContentPadding(params.contentPadding as ContentPadding | null | undefined)
        }
        if (typeof params.lazyContentSync === 'boolean') this.lazyContentSync = params.lazyContentSync
        if (typeof params.value === 'string') this.editor.setMarkdown(params.value)
        return { selectionState: this.editor.getSelectionState() }
      }
      case 'editor.setMarkdown': {
        this.editor.setMarkdown(String(params.markdown ?? ''))
        return { ok: true }
      }
      case 'editor.getMarkdown': {
        return { markdown: this.editor.getMarkdown() }
      }
      case 'editor.execCommand': {
        const command = String(params.command ?? '')
        const args = Array.isArray(params.args) ? params.args : []
        return { result: await this.editor.runCommand(command, ...args) }
      }
      case 'editor.runTableCommand': {
        const changed = this.editor.runTableCommand(String(params.command ?? '') as TableCommand)
        return { changed }
      }
      case 'editor.runBlockCommand': {
        const changed = this.editor.runBlockCommand(String(params.action ?? ''))
        return { changed }
      }
      case 'editor.resizeImage': {
        const percent = params.percent
        if (percent === 50 || percent === 75 || percent === 100) {
          return { changed: this.editor.resizeSelectedImagePercent(percent) }
        }
        const width = Number(params.width ?? 0)
        const height = typeof params.height === 'number' ? params.height : undefined
        return { changed: width > 0 ? this.editor.resizeSelectedImage(width, height) : false }
      }
      case 'editor.exportFile': {
        const handle = this.editor.getPlugin<{
          downloadMarkdown(fileName?: string): void | Promise<void>
          downloadHtml(fileName?: string): Promise<void>
          downloadImage(fileName?: string): Promise<void>
          downloadPdf(fileName?: string): Promise<void>
        }>('export')
        if (!handle) throw new Error('v5md export plugin is not installed')
        const kind = String(params.kind ?? 'markdown')
        const fileName = typeof params.fileName === 'string' ? params.fileName : undefined
        if (kind === 'markdown') await handle.api.downloadMarkdown(fileName)
        else if (kind === 'html') await handle.api.downloadHtml(fileName)
        else if (kind === 'image') await handle.api.downloadImage(fileName)
        else if (kind === 'pdf') await handle.api.downloadPdf(fileName)
        else throw new Error(`Unknown export kind: ${kind}`)
        return { ok: true }
      }
      case 'editor.undo': {
        this.editor.undo()
        return { canUndo: this.editor.canUndo(), canRedo: this.editor.canRedo() }
      }
      case 'editor.redo': {
        this.editor.redo()
        return { canUndo: this.editor.canUndo(), canRedo: this.editor.canRedo() }
      }
      case 'editor.insertText': {
        return { inserted: this.editor.insertText(String(params.text ?? '')) }
      }
      case 'editor.insertImage': {
        this.editor.restoreSavedSelection()
        this.editor.insertImageUrl(String(params.url ?? ''), typeof params.alt === 'string' ? params.alt : '')
        return { ok: true }
      }
      case 'editor.setTheme': {
        this.editor.setTheme(String(params.theme ?? ''))
        return { theme: this.editor.getTheme() }
      }
      case 'editor.setContentPadding': {
        this.editor.setContentPadding((params.padding ?? params.contentPadding) as ContentPadding | null | undefined)
        return { contentPadding: this.editor.getContentPadding() }
      }
      case 'editor.setEditable': {
        this.editor.setEditable(Boolean(params.editable))
        return { ok: true }
      }
      case 'editor.setLocale': {
        this.editor.setLocale(String(params.locale ?? ''))
        return { locale: this.editor.getLocale() }
      }
      case 'editor.setLayout': {
        this.editor.setLayout(String(params.layout ?? 'mobile') as EditorLayout)
        return { layout: this.editor.getLayout() }
      }
      case 'editor.openFind': {
        this.editor.openFind()
        return { ok: true }
      }
      case 'editor.toggleOutline': {
        const next = typeof params.visible === 'boolean' ? params.visible : !this.editor.isOutlineVisible()
        this.editor.setOutlineVisible(next)
        return { visible: this.editor.isOutlineVisible() }
      }
      case 'editor.getOutline': {
        return { outline: this.editor.getOutline() }
      }
      case 'editor.focus': {
        this.editor.focus()
        return { ok: true }
      }
      case 'editor.focusAt': {
        this.editor.focusAt(Number(params.offset ?? 0))
        return { ok: true }
      }
      case 'editor.blur': {
        this.editor.blur()
        return { ok: true }
      }
      case 'editor.getSelectionState': {
        return this.editor.getSelectionState()
      }
      default:
        throw new Error(`Unknown v5md bridge method: ${method}`)
    }
  }
}

export function mountBridge(options: MountBridgeOptions): V5mdBridge {
  return new V5mdBridge(options)
}
