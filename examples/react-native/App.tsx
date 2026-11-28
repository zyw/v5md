import Clipboard from '@react-native-clipboard/clipboard'
import React, { useCallback, useMemo, useRef, useState } from 'react'
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native'
import RNFS from 'react-native-fs'
import { launchImageLibrary } from 'react-native-image-picker'
import Share from 'react-native-share'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import {
  BRIDGE_PROTOCOL_VERSION,
  DEFAULT_MARKDOWN,
  INITIAL_SELECTION_STATE,
  buildInjectScript,
  normalizeSelectionState,
  parseBridgeMessage,
  type BridgeMessage,
  type SelectionToolbarState,
} from './src/v5mdBridge'
import { V5mdToolbar } from './src/V5mdToolbar'

const THEMES = ['paper', 'github', 'nord', 'tokyo-night', 'catppuccin'] as const

export default function App() {
  const webViewRef = useRef<WebView | null>(null)
  const requestSeq = useRef(0)

  const [selectionState, setSelectionState] = useState<SelectionToolbarState>(INITIAL_SELECTION_STATE)
  const [editable, setEditable] = useState(true)
  const [themeIndex, setThemeIndex] = useState(0)

  const embedSource = useMemo(() => {
    if (Platform.OS === 'android') {
      return { uri: 'file:///android_asset/v5md/embed.html' }
    }
    return { uri: 'v5md/embed.html' }
  }, [])

  const postToWeb = useCallback((message: BridgeMessage) => {
    webViewRef.current?.injectJavaScript(buildInjectScript(message))
  }, [])

  const sendRequest = useCallback(
    (method: string, params?: Record<string, unknown>) => {
      requestSeq.current += 1
      postToWeb({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'request',
        id: `rn-${requestSeq.current}`,
        method,
        ...(params ? { params } : {}),
      })
    },
    [postToWeb],
  )

  const sendResponse = useCallback(
    (id: string, result: Record<string, unknown>) => {
      postToWeb({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id,
        ok: true,
        result,
      })
    },
    [postToWeb],
  )

  const sendErrorResponse = useCallback(
    (id: string, error: string) => {
      postToWeb({
        v: BRIDGE_PROTOCOL_VERSION,
        kind: 'response',
        id,
        ok: false,
        error,
      })
    },
    [postToWeb],
  )

  const handleNativeRequest = useCallback(
    async (id: string, method: string, params: Record<string, unknown>) => {
      switch (method) {
        case 'native.pickImage': {
          const picked = await launchImageLibrary({
            mediaType: 'photo',
            selectionLimit: 1,
            includeBase64: true,
            quality: 0.85,
          })
          const asset = picked.assets?.[0]
          if (asset?.base64) {
            const mime = asset.type ?? 'image/jpeg'
            sendResponse(id, {
              url: `data:${mime};base64,${asset.base64}`,
              alt: asset.fileName ?? 'photo',
            })
          } else if (asset?.uri) {
            sendResponse(id, { url: asset.uri, alt: asset.fileName ?? 'photo' })
          } else {
            sendErrorResponse(id, 'Cancelled')
          }
          break
        }
        case 'native.openLink': {
          const url = typeof params.url === 'string' ? params.url : ''
          if (url) {
            await Linking.openURL(url)
          }
          sendResponse(id, { ok: true })
          break
        }
        case 'native.copy': {
          const text = typeof params.text === 'string' ? params.text : ''
          Clipboard.setString(text)
          sendResponse(id, { copied: true })
          break
        }
        case 'native.exportFile': {
          const fileName = typeof params.fileName === 'string' ? params.fileName : 'v5md-note.txt'
          const mimeType = typeof params.mimeType === 'string' ? params.mimeType : 'application/octet-stream'
          const base64 = typeof params.base64 === 'string' ? params.base64 : ''
          if (!base64) {
            sendErrorResponse(id, 'Empty export payload')
            return
          }
          const targetPath = `${RNFS.CachesDirectoryPath}/${fileName}`
          await RNFS.writeFile(targetPath, base64, 'base64')
          await Share.open({
            url: Platform.OS === 'android' ? `file://${targetPath}` : targetPath,
            type: mimeType,
          })
          sendResponse(id, { ok: true })
          break
        }
        default:
          sendErrorResponse(id, `Unsupported method: ${method}`)
      }
    },
    [sendErrorResponse, sendResponse],
  )

  const onWebMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const msg = parseBridgeMessage(event.nativeEvent.data)
      if (!msg) return

      if (msg.kind === 'event') {
        switch (msg.event) {
          case 'event.ready':
            sendRequest('editor.init', {
              value: DEFAULT_MARKDOWN,
              theme: THEMES[themeIndex],
              locale: 'zh-CN',
              layout: 'mobile',
              toolbar: false,
              outline: false,
            })
            if (msg.payload?.selectionState) {
              setSelectionState(normalizeSelectionState(msg.payload.selectionState))
            }
            break
          case 'event.selectionState':
            setSelectionState(normalizeSelectionState(msg.payload))
            break
          case 'event.haptic':
            Vibration.vibrate(msg.payload?.style === 'selection' ? 8 : 12)
            break
          default:
            break
        }
      } else if (msg.kind === 'request') {
        void handleNativeRequest(msg.id, msg.method, msg.params ?? {})
      }
    },
    [handleNativeRequest, sendRequest, themeIndex],
  )

  const cycleTheme = useCallback(() => {
    const nextIndex = (themeIndex + 1) % THEMES.length
    setThemeIndex(nextIndex)
    sendRequest('editor.setTheme', { theme: THEMES[nextIndex] })
  }, [sendRequest, themeIndex])

  const toggleEditable = useCallback(() => {
    const next = !editable
    setEditable(next)
    sendRequest('editor.setEditable', { editable: next })
  }, [editable, sendRequest])

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerGroup}>
          <HeaderButton
            label="↶"
            accessibilityLabel="Undo"
            disabled={!selectionState.canUndo}
            onPress={() => sendRequest('editor.undo')}
          />
          <HeaderButton
            label="↷"
            accessibilityLabel="Redo"
            disabled={!selectionState.canRedo}
            onPress={() => sendRequest('editor.redo')}
          />
        </View>
        <View style={styles.headerGroup}>
          <HeaderButton label="☰" accessibilityLabel="Outline" onPress={() => sendRequest('editor.toggleOutline')} />
          <HeaderButton label="⌕" accessibilityLabel="Find" onPress={() => sendRequest('editor.openFind')} />
          <HeaderButton
            label={editable ? '👁' : '✎'}
            accessibilityLabel={editable ? 'Preview' : 'Edit'}
            onPress={toggleEditable}
          />
          <HeaderButton label="◐" accessibilityLabel="Switch theme" onPress={cycleTheme} />
          <HeaderButton
            label="↑"
            accessibilityLabel="Export PDF"
            onPress={() => sendRequest('editor.exportFile', { kind: 'pdf', fileName: 'v5md-note' })}
          />
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <WebView
          ref={webViewRef}
          source={embedSource}
          originWhitelist={['*']}
          allowFileAccess={true}
          allowUniversalAccessFromFileURLs={true}
          allowingReadAccessToURL="v5md"
          hideKeyboardAccessoryView={true}
          keyboardDisplayRequiresUserAction={false}
          onMessage={onWebMessage}
          style={styles.webview}
        />

        {editable ? (
          <V5mdToolbar
            state={selectionState}
            onExecCommand={(command) => sendRequest('editor.execCommand', { command })}
            onTableCommand={(command) => sendRequest('editor.runTableCommand', { command })}
            onResizeImage={(percent) => sendRequest('editor.resizeImage', { percent })}
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

interface HeaderButtonProps {
  label: string
  accessibilityLabel: string
  disabled?: boolean
  onPress: () => void
}

function HeaderButton({ label, accessibilityLabel, disabled, onPress }: HeaderButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.headerButton,
        disabled && styles.headerButtonDisabled,
        pressed && styles.headerButtonPressed,
      ]}
    >
      <Text style={styles.headerButtonText}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    height: 48,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e4e4e7',
  },
  headerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButtonDisabled: {
    opacity: 0.35,
  },
  headerButtonPressed: {
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
  },
  headerButtonText: {
    fontSize: 17,
    color: '#18181b',
  },
  body: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
})
