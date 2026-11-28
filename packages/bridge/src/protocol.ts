export const BRIDGE_PROTOCOL_VERSION = 1 as const

export type BridgePlatform =
  | 'ios'
  | 'android'
  | 'react-native'
  | 'flutter'
  | 'uniapp'
  | 'capacitor'
  | 'iframe'
  | 'custom'

export interface BridgeRequestMessage {
  v: typeof BRIDGE_PROTOCOL_VERSION
  kind: 'request'
  id: string
  method: string
  params?: Record<string, unknown>
}

export interface BridgeResponseMessage {
  v: typeof BRIDGE_PROTOCOL_VERSION
  kind: 'response'
  id: string
  ok: boolean
  result?: unknown
  error?: string
}

export interface BridgeEventMessage {
  v: typeof BRIDGE_PROTOCOL_VERSION
  kind: 'event'
  event: string
  payload?: unknown
}

export type BridgeMessage = BridgeRequestMessage | BridgeResponseMessage | BridgeEventMessage

export interface BridgeImageResult {
  url: string
  alt?: string
}

export interface BridgeExportPayload {
  fileName: string
  mimeType: string
  base64: string
}

export type BridgeHapticStyle = 'light' | 'selection'

export function isBridgeMessage(value: unknown): value is BridgeMessage {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (record.v !== BRIDGE_PROTOCOL_VERSION) return false
  if (record.kind === 'request') {
    return typeof record.id === 'string' && typeof record.method === 'string'
  }
  if (record.kind === 'response') {
    return typeof record.id === 'string' && typeof record.ok === 'boolean'
  }
  if (record.kind === 'event') {
    return typeof record.event === 'string'
  }
  return false
}

export function parseBridgeMessage(raw: unknown): BridgeMessage | null {
  if (typeof raw === 'string') {
    if (!raw.trim().startsWith('{')) return null
    try {
      const parsed: unknown = JSON.parse(raw)
      return isBridgeMessage(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  return isBridgeMessage(raw) ? raw : null
}
