import { Browser } from '@capacitor/browser'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Clipboard } from '@capacitor/clipboard'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Keyboard } from '@capacitor/keyboard'
import { Share } from '@capacitor/share'
import {
  BRIDGE_PROTOCOL_VERSION,
  type BridgeMessage,
  type BridgeRequestMessage,
  type BridgeTransport,
} from '@v5md/bridge'
import type { SelectionToolbarState } from '@v5md/view'

export interface CapacitorBridgeHost {
  transport: BridgeTransport
  sendCommand: (method: string, params?: Record<string, unknown>) => void
  onSelectionState: (listener: (state: SelectionToolbarState) => void) => () => void
  onReady: (listener: () => void) => () => void
  dispose: () => void
}

export function createCapacitorBridgeHost(): CapacitorBridgeHost {
  const webListeners = new Set<(message: BridgeMessage) => void>()
  const selectionListeners = new Set<(state: SelectionToolbarState) => void>()
  const readyListeners = new Set<() => void>()
  let requestSeq = 0
  let keyboardShowHandle: { remove: () => Promise<void> } | null = null
  let keyboardHideHandle: { remove: () => Promise<void> } | null = null

  const postToWeb = (message: BridgeMessage) => {
    queueMicrotask(() => {
      for (const listener of webListeners) listener(message)
    })
  }

  const sendResponse = (id: string, result: Record<string, unknown>) => {
    postToWeb({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'response',
      id,
      ok: true,
      result,
    })
  }

  const sendErrorResponse = (id: string, error: string) => {
    postToWeb({
      v: BRIDGE_PROTOCOL_VERSION,
      kind: 'response',
      id,
      ok: false,
      error,
    })
  }

  const handleNativeRequest = async (msg: BridgeRequestMessage) => {
    const params = msg.params ?? {}
    try {
      switch (msg.method) {
        case 'native.pickImage': {
          const photo = await Camera.getPhoto({
            source: CameraSource.Prompt,
            resultType: CameraResultType.DataUrl,
            quality: 85,
          })
          if (photo.dataUrl) {
            sendResponse(msg.id, { url: photo.dataUrl, alt: 'photo' })
          } else {
            sendErrorResponse(msg.id, 'Cancelled')
          }
          break
        }
        case 'native.openLink': {
          const url = typeof params.url === 'string' ? params.url : ''
          if (url) {
            await Browser.open({ url })
          }
          sendResponse(msg.id, { ok: true })
          break
        }
        case 'native.copy': {
          const text = typeof params.text === 'string' ? params.text : ''
          await Clipboard.write({ string: text })
          sendResponse(msg.id, { copied: true })
          break
        }
        case 'native.exportFile': {
          const fileName = typeof params.fileName === 'string' ? params.fileName : 'v5md-note.txt'
          const base64 = typeof params.base64 === 'string' ? params.base64 : ''
          const saved = await Filesystem.writeFile({
            path: fileName,
            data: base64,
            directory: Directory.Cache,
          })
          await Share.share({
            title: fileName,
            url: saved.uri,
          })
          sendResponse(msg.id, { ok: true })
          break
        }
        default:
          sendErrorResponse(msg.id, `Unsupported method: ${msg.method}`)
      }
    } catch (error) {
      sendErrorResponse(msg.id, error instanceof Error ? error.message : String(error))
    }
  }

  const transport: BridgeTransport = {
    platform: 'capacitor',
    post(message) {
      if (message.kind === 'event') {
        if (message.event === 'event.ready') {
          for (const listener of readyListeners) listener()
        } else if (message.event === 'event.selectionState' && message.payload) {
          for (const listener of selectionListeners) {
            listener(message.payload as SelectionToolbarState)
          }
        } else if (message.event === 'event.haptic' && Capacitor.isNativePlatform()) {
          const style = (message.payload as { style?: string } | undefined)?.style
          if (style === 'selection') {
            void Haptics.selectionChanged()
          } else {
            void Haptics.impact({ style: ImpactStyle.Light })
          }
        }
      } else if (message.kind === 'request') {
        void handleNativeRequest(message)
      }
    },
    subscribe(handler) {
      webListeners.add(handler)
      return () => {
        webListeners.delete(handler)
      }
    },
  }

  if (Capacitor.isNativePlatform()) {
    void Keyboard.addListener('keyboardWillShow', (info) => {
      document.documentElement.style.setProperty('--cap-keyboard-height', `${info.keyboardHeight}px`)
    }).then((handle) => {
      keyboardShowHandle = handle
    })
    void Keyboard.addListener('keyboardWillHide', () => {
      document.documentElement.style.setProperty('--cap-keyboard-height', '0px')
    }).then((handle) => {
      keyboardHideHandle = handle
    })
  }

  return {
    transport,
    sendCommand(method, params) {
      requestSeq += 1
      postToWeb({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'request',
        id: `cap-${requestSeq}`,
        method,
        ...(params ? { params } : {}),
      })
    },
    onSelectionState(listener) {
      selectionListeners.add(listener)
      return () => selectionListeners.delete(listener)
    },
    onReady(listener) {
      readyListeners.add(listener)
      return () => readyListeners.delete(listener)
    },
    dispose() {
      void keyboardShowHandle?.remove()
      void keyboardHideHandle?.remove()
      webListeners.clear()
      selectionListeners.clear()
      readyListeners.clear()
    },
  }
}
