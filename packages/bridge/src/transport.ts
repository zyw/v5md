import { parseBridgeMessage, type BridgeMessage, type BridgePlatform } from './protocol.js'

export interface BridgeTransport {
  readonly platform: BridgePlatform
  post(message: BridgeMessage): void
  subscribe(handler: (message: BridgeMessage) => void): () => void
}

export interface TransportOptions {
  /** iOS WKScriptMessageHandler name. Defaults to `'v5md'`. */
  iosHandler?: string
  /** Android `@JavascriptInterface` global name. Defaults to `'V5mdAndroid'`. */
  androidInterface?: string
  /** HarmonyOS `ArkWeb` `javaScriptProxy` global name. Defaults to `'V5mdHarmony'`. */
  harmonyInterface?: string
  /** Flutter JavaScriptChannel global name. Defaults to `'V5mdFlutter'`. */
  flutterChannel?: string
  /** `window.parent.postMessage` targetOrigin. Defaults to `'*'`. */
  targetOrigin?: string
  /** Custom window reference (defaults to global `window`). */
  win?: Window
}

interface BridgeGlobals {
  ReactNativeWebView?: { postMessage?: (data: string) => void }
  flutter_inappwebview?: { callHandler?: (name: string, ...args: unknown[]) => unknown }
  uni?: { postMessage?: (payload: { data: unknown }) => void }
  Capacitor?: { isNativePlatform?: () => boolean }
  webkit?: { messageHandlers?: Record<string, { postMessage?: (payload: unknown) => void }> }
  __v5mdBridgeReceive?: (raw: unknown) => void
}

const DEFAULT_IOS_HANDLER = 'v5md'
const DEFAULT_ANDROID_INTERFACE = 'V5mdAndroid'
const DEFAULT_HARMONY_INTERFACE = 'V5mdHarmony'
const DEFAULT_FLUTTER_CHANNEL = 'V5mdFlutter'

function globalsOf(win: Window): BridgeGlobals & Record<string, unknown> {
  return win as unknown as BridgeGlobals & Record<string, unknown>
}

function getAndroidChannel(win: Window, interfaceName: string): { postMessage?: (data: string) => void } | undefined {
  const candidate = globalsOf(win)[interfaceName]
  if (!candidate || typeof candidate !== 'object') return undefined
  const postMessage = (candidate as { postMessage?: unknown }).postMessage
  return typeof postMessage === 'function' ? (candidate as { postMessage: (data: string) => void }) : undefined
}

function getHarmonyChannel(win: Window, interfaceName: string): { postMessage?: (data: string) => void } | undefined {
  const candidate = globalsOf(win)[interfaceName]
  if (!candidate || typeof candidate !== 'object') return undefined
  const postMessage = (candidate as { postMessage?: unknown }).postMessage
  return typeof postMessage === 'function' ? (candidate as { postMessage: (data: string) => void }) : undefined
}

function getFlutterChannel(win: Window, channelName: string): { postMessage?: (data: string) => void } | undefined {
  const candidate = globalsOf(win)[channelName]
  if (!candidate || typeof candidate !== 'object') return undefined
  const postMessage = (candidate as { postMessage?: unknown }).postMessage
  return typeof postMessage === 'function' ? (candidate as { postMessage: (data: string) => void }) : undefined
}

export function detectPlatform(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
  options: TransportOptions = {},
): BridgePlatform {
  if (!win) return 'custom'
  const g = globalsOf(win)
  const iosHandler = options.iosHandler ?? DEFAULT_IOS_HANDLER
  const androidInterface = options.androidInterface ?? DEFAULT_ANDROID_INTERFACE
  const harmonyInterface = options.harmonyInterface ?? DEFAULT_HARMONY_INTERFACE
  const flutterChannel = options.flutterChannel ?? DEFAULT_FLUTTER_CHANNEL

  if (typeof g.ReactNativeWebView?.postMessage === 'function') return 'react-native'
  if (typeof g.flutter_inappwebview?.callHandler === 'function' || getFlutterChannel(win, flutterChannel)) {
    return 'flutter'
  }
  if (typeof g.uni?.postMessage === 'function') return 'uniapp'
  if (typeof g.Capacitor?.isNativePlatform === 'function' && g.Capacitor.isNativePlatform()) {
    return 'capacitor'
  }
  if (getHarmonyChannel(win, harmonyInterface)) return 'harmonyos'
  if (typeof g.webkit?.messageHandlers?.[iosHandler]?.postMessage === 'function') return 'ios'
  if (getAndroidChannel(win, androidInterface)) return 'android'
  return 'iframe'
}

export function createAutoTransport(options: TransportOptions = {}): BridgeTransport {
  const win = options.win ?? (typeof window !== 'undefined' ? window : undefined)
  const iosHandler = options.iosHandler ?? DEFAULT_IOS_HANDLER
  const androidInterface = options.androidInterface ?? DEFAULT_ANDROID_INTERFACE
  const harmonyInterface = options.harmonyInterface ?? DEFAULT_HARMONY_INTERFACE
  const flutterChannel = options.flutterChannel ?? DEFAULT_FLUTTER_CHANNEL
  const targetOrigin = options.targetOrigin ?? '*'
  const platform = detectPlatform(win, options)
  const handlers = new Set<(message: BridgeMessage) => void>()

  const post = (message: BridgeMessage): void => {
    if (!win) return
    const g = globalsOf(win)
    const serialized = JSON.stringify(message)

    if (platform === 'react-native') {
      g.ReactNativeWebView?.postMessage?.(serialized)
      return
    }
    if (platform === 'flutter') {
      if (typeof g.flutter_inappwebview?.callHandler === 'function') {
        g.flutter_inappwebview.callHandler(flutterChannel, message)
      } else {
        getFlutterChannel(win, flutterChannel)?.postMessage?.(serialized)
      }
      return
    }
    if (platform === 'uniapp') {
      g.uni?.postMessage?.({ data: message })
      return
    }
    if (platform === 'harmonyos') {
      getHarmonyChannel(win, harmonyInterface)?.postMessage?.(serialized)
      return
    }
    if (platform === 'ios') {
      g.webkit?.messageHandlers?.[iosHandler]?.postMessage?.(message)
      return
    }
    if (platform === 'android') {
      getAndroidChannel(win, androidInterface)?.postMessage?.(serialized)
      return
    }
    if (platform === 'capacitor') {
      const ios = g.webkit?.messageHandlers?.[iosHandler]
      if (typeof ios?.postMessage === 'function') {
        ios.postMessage(message)
        return
      }
      const android = getAndroidChannel(win, androidInterface)
      if (android?.postMessage) {
        android.postMessage(serialized)
        return
      }
    }
    if (win.parent && win.parent !== win) {
      win.parent.postMessage(message, targetOrigin)
    } else {
      win.postMessage(message, targetOrigin)
    }
  }

  const dispatch = (raw: unknown): void => {
    const msg = parseBridgeMessage(raw)
    if (!msg) return
    for (const handler of handlers) handler(msg)
  }

  const onWindowMessage = (event: MessageEvent): void => {
    dispatch(event.data)
  }

  let listening = false

  const subscribe = (handler: (message: BridgeMessage) => void): (() => void) => {
    handlers.add(handler)
    if (win && !listening) {
      listening = true
      globalsOf(win).__v5mdBridgeReceive = dispatch
      win.addEventListener('message', onWindowMessage)
    }
    return () => {
      handlers.delete(handler)
      if (win && listening && handlers.size === 0) {
        listening = false
        win.removeEventListener('message', onWindowMessage)
        if (globalsOf(win).__v5mdBridgeReceive === dispatch) {
          delete globalsOf(win).__v5mdBridgeReceive
        }
      }
    }
  }

  return { platform, post, subscribe }
}
