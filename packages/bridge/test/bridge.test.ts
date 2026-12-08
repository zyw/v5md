import { describe, expect, it, vi } from 'vitest'
import { createExportPlugin } from '@v5md/plugin-export'
import {
  BRIDGE_PROTOCOL_VERSION,
  createAutoTransport,
  detectPlatform,
  mountBridge,
  type BridgeMessage,
  type BridgeTransport,
} from '../src/index.ts'

function createMemoryTransport() {
  const posted: BridgeMessage[] = []
  const listeners = new Set<(message: BridgeMessage) => void>()
  const transport: BridgeTransport = {
    platform: 'custom',
    post(message) {
      posted.push(message)
    },
    subscribe(handler) {
      listeners.add(handler)
      return () => {
        listeners.delete(handler)
      }
    },
  }
  const deliver = (message: BridgeMessage) => {
    for (const listener of listeners) listener(message)
  }
  return { transport, posted, deliver }
}

describe('@v5md/bridge', () => {
  it('detects mobile WebView platforms accurately', () => {
    expect(detectPlatform({ ReactNativeWebView: { postMessage: vi.fn() } } as unknown as Window)).toBe('react-native')
    expect(detectPlatform({ V5mdFlutter: { postMessage: vi.fn() } } as unknown as Window)).toBe('flutter')
    expect(detectPlatform({ uni: { postMessage: vi.fn() } } as unknown as Window)).toBe('uniapp')
    expect(detectPlatform({ Capacitor: { isNativePlatform: () => true } } as unknown as Window)).toBe('capacitor')
    expect(detectPlatform({ V5mdHarmony: { postMessage: vi.fn() } } as unknown as Window)).toBe('harmonyos')
    expect(
      detectPlatform({ CustomHarmony: { postMessage: vi.fn() } } as unknown as Window, {
        harmonyInterface: 'CustomHarmony',
      }),
    ).toBe('harmonyos')
    expect(
      detectPlatform({ webkit: { messageHandlers: { v5md: { postMessage: vi.fn() } } } } as unknown as Window),
    ).toBe('ios')
    expect(detectPlatform({ V5mdAndroid: { postMessage: vi.fn() } } as unknown as Window)).toBe('android')
    expect(detectPlatform({} as unknown as Window)).toBe('iframe')
  })

  it('posts and receives messages through HarmonyOS ArkWeb javaScriptProxy transport', () => {
    const postMessage = vi.fn()
    const listeners = new Map<string, Set<EventListener>>()
    const fakeWin = {
      V5mdHarmony: { postMessage },
      addEventListener(type: string, listener: EventListener) {
        let set = listeners.get(type)
        if (!set) {
          set = new Set()
          listeners.set(type, set)
        }
        set.add(listener)
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener)
      },
    } as unknown as Window & { __v5mdBridgeReceive?: (raw: unknown) => void }

    const transport = createAutoTransport({ win: fakeWin })
    expect(transport.platform).toBe('harmonyos')

    const received: BridgeMessage[] = []
    const unsubscribe = transport.subscribe((msg) => received.push(msg))

    const outgoing: BridgeMessage = {
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'event',
      event: 'event.haptic',
      payload: { style: 'light' },
    }
    transport.post(outgoing)
    expect(postMessage).toHaveBeenCalledWith(JSON.stringify(outgoing))

    fakeWin.__v5mdBridgeReceive?.({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'oh-1',
      method: 'editor.undo',
    })
    expect(received).toEqual([
      {
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'request',
        id: 'oh-1',
        method: 'editor.undo',
      },
    ])

    unsubscribe()
    expect(fakeWin.__v5mdBridgeReceive).toBeUndefined()
  })

  it('mounts in Mode B by default, emits ready, and handles native RPC commands', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const { transport, posted, deliver } = createMemoryTransport()
    const bridge = mountBridge({
      element: host,
      transport,
      changeDebounceMs: 0,
      editorOptions: { value: 'hello\n' },
    })

    const editor = bridge.getEditor()
    expect(editor.getLayout()).toBe('mobile')
    expect(editor.isToolbarVisible()).toBe(false)
    expect(posted[0]).toMatchObject({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'event',
      event: 'event.ready',
      payload: { platform: 'custom', layout: 'mobile' },
    })

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'n-1',
      method: 'editor.setMarkdown',
      params: { markdown: 'world\n' },
    })
    await Promise.resolve()
    expect(editor.getMarkdown()).toBe('world\n')

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'n-2',
      method: 'editor.focusAt',
      params: { offset: 2 },
    })
    await Promise.resolve()

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'n-3',
      method: 'editor.execCommand',
      params: { command: 'heading2' },
    })
    await Promise.resolve()
    expect(editor.getMarkdown()).toBe('## world\n')

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'n-4',
      method: 'editor.getMarkdown',
    })
    await Promise.resolve()
    expect(posted.find((m) => m.kind === 'response' && m.id === 'n-4')).toMatchObject({
      kind: 'response',
      id: 'n-4',
      ok: true,
      result: { markdown: '## world\n' },
    })

    const selectionEvents = posted.filter((m) => m.kind === 'event' && m.event === 'event.selectionState')
    expect(selectionEvents.length).toBeGreaterThan(0)

    bridge.destroy()
    host.remove()
  })

  it('handles native.pickImage and native.openLink round-trips', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const { transport, posted, deliver } = createMemoryTransport()
    const bridge = mountBridge({
      element: host,
      transport,
      editorOptions: { value: 'Look [here](https://example.com) and ' },
    })
    const editor = bridge.getEditor()
    editor.focusAt(editor.getMarkdown().length)

    // Trigger image picker via editor toolbar hook
    const onPick = (editor as unknown as { options: { onPickImage?: () => void } }).options.onPickImage
    onPick?.()
    const pickReq = posted.find((m) => m.kind === 'request' && m.method === 'native.pickImage')
    expect(pickReq).toBeDefined()
    if (pickReq?.kind === 'request') {
      deliver({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: pickReq.id,
        ok: true,
        result: { url: 'https://cdn.example.com/a.png', alt: 'demo' },
      })
    }
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(editor.getMarkdown()).toContain('![demo](https://cdn.example.com/a.png)')

    // Trigger link open in preview mode
    editor.setEditable(false)
    host
      .querySelector<HTMLAnchorElement>('a.v5-link')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    const openReq = posted.find((m) => m.kind === 'request' && m.method === 'native.openLink')
    expect(openReq).toMatchObject({
      kind: 'request',
      method: 'native.openLink',
      params: { url: 'https://example.com/' },
    })
    if (openReq?.kind === 'request') {
      deliver({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: openReq.id,
        ok: true,
        result: { ok: true },
      })
    }

    bridge.destroy()
    host.remove()
  })

  it('handles editor.resizeImage and editor.exportFile via createExportSaveHandler()', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const { transport, posted, deliver } = createMemoryTransport()
    const bridge = mountBridge({
      element: host,
      transport,
      editorOptions: { value: '![pic](https://example.com/a.png)\n' },
    })
    const editor = bridge.getEditor()
    editor.use(createExportPlugin({ fileName: 'mobile-doc', onSaveFile: bridge.createExportSaveHandler() }))
    editor.focusAt(editor.getMarkdown().indexOf('pic'))

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'img-1',
      method: 'editor.resizeImage',
      params: { percent: 50 },
    })
    await Promise.resolve()
    expect(editor.getMarkdown()).toContain('=180x')

    deliver({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'request',
      id: 'exp-1',
      method: 'editor.exportFile',
      params: { kind: 'markdown', fileName: 'out.md' },
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    const exportReq = posted.find((m) => m.kind === 'request' && m.method === 'native.exportFile')
    expect(exportReq).toMatchObject({
      kind: 'request',
      method: 'native.exportFile',
      params: { fileName: 'out.md', mimeType: 'text/markdown;charset=utf-8' },
    })
    if (exportReq?.kind === 'request') {
      deliver({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id: exportReq.id,
        ok: true,
        result: { ok: true },
      })
    }
    await new Promise((resolve) => setTimeout(resolve, 0))

    bridge.destroy()
    host.remove()
  })
})
