export { V5mdBridge, mountBridge } from './bridge.js'
export type { MountBridgeOptions } from './bridge.js'
export { BRIDGE_PROTOCOL_VERSION, isBridgeMessage, parseBridgeMessage } from './protocol.js'
export type {
  BridgeEventMessage,
  BridgeExportPayload,
  BridgeHapticStyle,
  BridgeImageResult,
  BridgeMessage,
  BridgePlatform,
  BridgeRequestMessage,
  BridgeResponseMessage,
} from './protocol.js'
export { createAutoTransport, detectPlatform } from './transport.js'
export type { BridgeTransport, TransportOptions } from './transport.js'
