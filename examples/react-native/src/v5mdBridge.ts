export const BRIDGE_PROTOCOL_VERSION = 1 as const

export interface SelectionToolbarState {
  formats: string[]
  headingLevel: number | null
  inTable: boolean
  inImage: boolean
  tableAlign: 'left' | 'center' | 'right' | null
  canUndo: boolean
  canRedo: boolean
  editable: boolean
  sourceMode: boolean
  focused: boolean
}

export const INITIAL_SELECTION_STATE: SelectionToolbarState = {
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
}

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
  payload?: Record<string, unknown>
}

export type BridgeMessage = BridgeRequestMessage | BridgeResponseMessage | BridgeEventMessage

export const DEFAULT_MARKDOWN =
  '# v5md for React Native\n\n在移动设备上所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n'

export function parseBridgeMessage(raw: string): BridgeMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const record = parsed as Record<string, unknown>
    if (record.v !== BRIDGE_PROTOCOL_VERSION) return null
    if (record.kind === 'event' && typeof record.event === 'string') {
      return parsed as BridgeEventMessage
    }
    if (record.kind === 'request' && typeof record.id === 'string' && typeof record.method === 'string') {
      return parsed as BridgeRequestMessage
    }
    if (record.kind === 'response' && typeof record.id === 'string' && typeof record.ok === 'boolean') {
      return parsed as BridgeResponseMessage
    }
    return null
  } catch {
    return null
  }
}

export function buildInjectScript(message: BridgeMessage): string {
  const serialized = JSON.stringify(message)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `window.__v5mdBridgeReceive && window.__v5mdBridgeReceive(${serialized}); true;`
}

export function normalizeSelectionState(raw: unknown): SelectionToolbarState {
  if (!raw || typeof raw !== 'object') return INITIAL_SELECTION_STATE
  const s = raw as Record<string, unknown>
  const tableAlign =
    s.tableAlign === 'left' || s.tableAlign === 'center' || s.tableAlign === 'right' ? s.tableAlign : null
  return {
    formats: Array.isArray(s.formats) ? s.formats.map(String) : [],
    headingLevel: typeof s.headingLevel === 'number' ? s.headingLevel : null,
    inTable: Boolean(s.inTable),
    inImage: Boolean(s.inImage),
    tableAlign,
    canUndo: Boolean(s.canUndo),
    canRedo: Boolean(s.canRedo),
    editable: s.editable !== false,
    sourceMode: Boolean(s.sourceMode),
    focused: Boolean(s.focused),
  }
}
