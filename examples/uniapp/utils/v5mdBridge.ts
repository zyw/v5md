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
  '# v5md for UniApp\n\n在 UniApp `<web-view>` 中所见即所得地编写 Markdown。\n\n- 支持 **粗体**、*斜体*、`行内代码`\n- 支持表格、任务列表与图片缩放\n'

export function isBridgeMessage(value: unknown): value is BridgeMessage {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (record.v !== BRIDGE_PROTOCOL_VERSION) return false
  if (record.kind === 'event') return typeof record.event === 'string'
  if (record.kind === 'request') return typeof record.id === 'string' && typeof record.method === 'string'
  if (record.kind === 'response') return typeof record.id === 'string' && typeof record.ok === 'boolean'
  return false
}

export function buildEvalBridgeCall(message: BridgeMessage): string {
  const serialized = JSON.stringify(message)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `window.__v5mdBridgeReceive && window.__v5mdBridgeReceive(${serialized});`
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
