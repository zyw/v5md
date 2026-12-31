import { memo, useCallback, useEffect, useRef } from 'react'
import { Editor, type ContentPadding, type EditorOptions, type LocaleCode, type ThemeId } from '@v5md/view'

export interface V5EditorProps {
  value: string
  onChange?: (markdown: string) => void
  placeholder?: string
  locale?: LocaleCode | string
  theme?: ThemeId | string
  contentPadding?: ContentPadding
  className?: string
  editable?: boolean
  plugins?: EditorOptions['plugins']
  onUploadImage?: EditorOptions['onUploadImage']
  onPickImage?: EditorOptions['onPickImage']
  onFindRequest?: EditorOptions['onFindRequest']
  resolveAssetUrl?: EditorOptions['resolveAssetUrl']
  onReady?: (editor: Editor) => void
}

const Frame = memo(function Frame({
  hostRef,
  className,
}: {
  hostRef: (element: HTMLDivElement | null) => void
  className?: string
}) {
  return <div ref={hostRef} className={className} />
})

export function V5Editor({
  value,
  onChange,
  placeholder,
  locale,
  theme,
  contentPadding,
  onUploadImage,
  onPickImage,
  onFindRequest,
  resolveAssetUrl,
  onReady,
  editable = true,
  plugins,
  className,
}: V5EditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const editorRef = useRef<Editor | null>(null)
  const onChangeRef = useRef(onChange)
  const uploadRef = useRef(onUploadImage)
  const pickRef = useRef(onPickImage)
  const findRef = useRef(onFindRequest)
  const resolveAssetRef = useRef(resolveAssetUrl)
  const readyRef = useRef(onReady)
  onChangeRef.current = onChange
  uploadRef.current = onUploadImage
  pickRef.current = onPickImage
  findRef.current = onFindRequest
  resolveAssetRef.current = resolveAssetUrl
  readyRef.current = onReady
  const setHost = useCallback((element: HTMLDivElement | null) => {
    hostRef.current = element
  }, [])

  useEffect(() => {
    const element = hostRef.current
    if (!element) return
    const editor = new Editor({
      element,
      value,
      placeholder,
      locale,
      theme,
      contentPadding,
      editable,
      plugins,
      onChange(markdown) {
        onChangeRef.current?.(markdown)
      },
      onUploadImage: onUploadImage ? (file) => uploadRef.current?.(file) ?? '' : undefined,
      onPickImage() {
        const pick = pickRef.current
        if (!pick) return false
        return pick()
      },
      onFindRequest(request) {
        const find = findRef.current
        if (find) find(request)
        else editorRef.current?.openFind()
      },
      resolveAssetUrl: resolveAssetUrl ? (url, kind) => resolveAssetRef.current?.(url, kind) : undefined,
    })
    editorRef.current = editor
    readyRef.current?.(editor)
    return () => {
      editor.destroy()
      editorRef.current = null
    }
    // The editor owns the DOM after mount. Later prop changes go through the effects below.
  }, [])

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    if (value !== editor.getMarkdown()) editor.setMarkdown(value)
  }, [value])

  useEffect(() => {
    editorRef.current?.setEditable(editable)
  }, [editable])

  useEffect(() => {
    if (placeholder !== undefined) editorRef.current?.setPlaceholder(placeholder)
  }, [placeholder])

  useEffect(() => {
    if (locale !== undefined) editorRef.current?.setLocale(locale)
  }, [locale])

  useEffect(() => {
    if (theme !== undefined) editorRef.current?.setTheme(theme)
  }, [theme])

  useEffect(() => {
    editorRef.current?.setContentPadding(contentPadding)
  }, [contentPadding])

  return <Frame className={['v5md-host', className].filter(Boolean).join(' ')} hostRef={setHost} />
}
