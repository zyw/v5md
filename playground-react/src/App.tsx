import { useEffect, useMemo, useRef, useState } from 'react'
import type { Editor } from '@v5md/view'
import { V5Editor } from '@v5md/react'
import { createEchartsPlugin } from '@v5md/plugin-echarts'
import { createExportPlugin, type ExportApi } from '@v5md/plugin-export'
import { createMermaidPlugin } from '@v5md/plugin-mermaid'
import { createMindmapPlugin } from '@v5md/plugin-mindmap'
import { createTypographyPlugin, type TypographyApi } from '@v5md/plugin-typography'
import { createVideoPlugin } from '@v5md/plugin-video'
import {
  DEFAULT_PLAYGROUND_PADDING,
  detectPlaygroundLocale,
  PLAYGROUND_PADDING_PRESETS,
  playgroundCopy,
  PLAYGROUND_THEME_GROUPS,
  type PlaygroundLocale,
  type PlaygroundPadding,
  type PlaygroundThemeId,
} from '@v5md/playground-ui'
import '@v5md/view/theme.css'

const SCROLL_TOP_THRESHOLD = 320

export function App() {
  const [locale, setLocale] = useState<PlaygroundLocale>(() => detectPlaygroundLocale())
  const copy = useMemo(() => playgroundCopy(locale), [locale])
  const [markdown, setMarkdown] = useState(copy.sample)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [typography, setTypography] = useState<TypographyApi | null>(null)
  const [exporter, setExporter] = useState<ExportApi | null>(null)
  const [sourceMode, setSourceMode] = useState(false)
  const [preview, setPreview] = useState(false)
  const [showOutline, setShowOutline] = useState(true)
  const [showToolbar, setShowToolbar] = useState(true)
  const [toolbarSticky, setToolbarSticky] = useState(true)
  const [outlineSticky, setOutlineSticky] = useState(true)
  const [showLineNumbers, setShowLineNumbers] = useState(true)
  const [fontSize, setFontSize] = useState(15)
  const [contentPadding, setContentPadding] = useState<PlaygroundPadding>(() => ({ ...DEFAULT_PLAYGROUND_PADDING }))
  const [paddingMenuOpen, setPaddingMenuOpen] = useState(false)
  const [theme, setTheme] = useState<PlaygroundThemeId>('paper')
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  type ExportKind = 'markdown' | 'html' | 'image' | 'pdf'
  const [exportFeedback, setExportFeedback] = useState<{
    kind: ExportKind
    phase: 'exporting' | 'done' | 'error'
  } | null>(null)
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const paddingMenuRef = useRef<HTMLDivElement | null>(null)
  const themeMenuRef = useRef<HTMLDivElement | null>(null)

  const plugins = useMemo(
    () => [
      createTypographyPlugin({ defaultSize: 15 }),
      createExportPlugin({ title: copy.exportTitle, locale }),
      createMermaidPlugin({ locale }),
      createMindmapPlugin({ locale }),
      createEchartsPlugin({ locale }),
      createVideoPlugin({ locale }),
    ],
    [copy.exportTitle, locale],
  )

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > SCROLL_TOP_THRESHOLD)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (exportTimerRef.current !== null) {
        clearTimeout(exportTimerRef.current)
        exportTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!themeMenuOpen && !paddingMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (themeMenuOpen && !themeMenuRef.current?.contains(target)) setThemeMenuOpen(false)
      if (paddingMenuOpen && !paddingMenuRef.current?.contains(target)) setPaddingMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setThemeMenuOpen(false)
        setPaddingMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [themeMenuOpen, paddingMenuOpen])

  function changeLocale(next: PlaygroundLocale) {
    if (next === locale) return
    setLocale(next)
    setMarkdown(playgroundCopy(next).sample)
    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current)
      exportTimerRef.current = null
    }
    setExportFeedback(null)
  }

  function changeFontSize(next: number) {
    const size = Math.min(28, Math.max(12, next))
    setFontSize(size)
    typography?.setFontSize(size)
  }

  function changeTheme(next: PlaygroundThemeId) {
    setTheme(next)
    setThemeMenuOpen(false)
    editor?.setTheme(next)
  }

  function updatePaddingSide(side: keyof PlaygroundPadding, raw: string) {
    const parsed = raw === '' ? 0 : Number(raw)
    if (!Number.isFinite(parsed)) return
    const value = Math.min(160, Math.max(0, Math.round(parsed)))
    setContentPadding((prev) => ({ ...prev, [side]: value }))
  }

  function isPaddingPresetActive(preset: PlaygroundPadding) {
    return (
      contentPadding.top === preset.top &&
      contentPadding.right === preset.right &&
      contentPadding.bottom === preset.bottom &&
      contentPadding.left === preset.left
    )
  }

  const hasCustomPadding = !isPaddingPresetActive(DEFAULT_PLAYGROUND_PADDING)

  async function exportFile(kind: 'markdown' | 'html' | 'image' | 'pdf') {
    if (!exporter) return
    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current)
      exportTimerRef.current = null
    }
    setExportFeedback({ kind, phase: 'exporting' })
    try {
      if (kind === 'markdown') exporter.downloadMarkdown(copy.exportFile('md'))
      else if (kind === 'html') await exporter.downloadHtml(copy.exportFile('html'))
      else if (kind === 'image') await exporter.downloadImage(copy.exportFile('png'))
      else await exporter.downloadPdf(copy.exportFile('pdf'))
      setExportFeedback({ kind, phase: 'done' })
    } catch {
      setExportFeedback({ kind, phase: 'error' })
    }
    exportTimerRef.current = setTimeout(() => {
      exportTimerRef.current = null
      setExportFeedback(null)
    }, 1800)
  }

  function exportButtonLabel(kind: 'markdown' | 'html' | 'image' | 'pdf', fallback: string) {
    if (exportFeedback?.kind !== kind) return fallback
    if (exportFeedback.phase === 'exporting') return copy.exporting
    if (exportFeedback.phase === 'done') return copy.exported
    return copy.exportFailed
  }

  return (
    <main className="page">
      <div className="atmosphere" aria-hidden="true" />
      <header className="topbar">
        <div className="masthead">
          <div className="brand">
            <img className="brand-lockup" src="/brand/v5md-horizontal-color.svg" alt="v5md" height={44} />
          </div>
          <div className="masthead-side">
            <div className="lang-switch" role="group" aria-label={copy.langGroup}>
              <button
                type="button"
                className="chip chip-lang"
                aria-pressed={locale === 'zh-CN'}
                onClick={() => changeLocale('zh-CN')}
              >
                {copy.langZh}
              </button>
              <button
                type="button"
                className="chip chip-lang"
                aria-pressed={locale === 'en'}
                onClick={() => changeLocale('en')}
              >
                {copy.langEn}
              </button>
            </div>
          </div>
        </div>
        <div className="controls">
          <div className="control-group" role="group" aria-label={copy.view}>
            <button
              type="button"
              className="chip"
              aria-pressed={showOutline}
              onClick={() => {
                const next = !showOutline
                setShowOutline(next)
                editor?.setOutlineVisible(next)
              }}
            >
              {copy.outline}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={showToolbar}
              onClick={() => {
                const next = !showToolbar
                setShowToolbar(next)
                editor?.setToolbarVisible(next)
              }}
            >
              {copy.toolbar}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={preview}
              onClick={() => {
                const next = !preview
                setPreview(next)
                if (next && sourceMode) {
                  setSourceMode(false)
                  editor?.setSourceMode(false)
                }
              }}
            >
              {preview ? copy.edit : copy.preview}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={sourceMode}
              onClick={() => {
                const next = !sourceMode
                setSourceMode(next)
                editor?.setSourceMode(next)
                if (next) {
                  setPreview(false)
                  setPaddingMenuOpen(false)
                }
              }}
            >
              {copy.source}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={showLineNumbers}
              disabled={!sourceMode}
              onClick={() => {
                const next = !showLineNumbers
                setShowLineNumbers(next)
                editor?.setLineNumbersVisible(next)
              }}
            >
              {copy.lineNumbers}
            </button>
          </div>
          <div className="control-group" role="group" aria-label={copy.pin}>
            <button
              type="button"
              className="chip"
              aria-pressed={toolbarSticky}
              disabled={!showToolbar}
              onClick={() => {
                const next = !toolbarSticky
                setToolbarSticky(next)
                editor?.setToolbarSticky(next)
              }}
            >
              {copy.pinToolbar}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={outlineSticky}
              disabled={!showOutline}
              onClick={() => {
                const next = !outlineSticky
                setOutlineSticky(next)
                editor?.setOutlineSticky(next)
              }}
            >
              {copy.pinOutline}
            </button>
          </div>
          <div className="control-group" role="group" aria-label={copy.editGroup}>
            <button type="button" className="chip" onClick={() => editor?.undo()}>
              {copy.undo}
            </button>
            <button type="button" className="chip" onClick={() => editor?.redo()}>
              {copy.redo}
            </button>
            <button type="button" className="chip" onClick={() => editor?.openFind()}>
              {copy.find}
            </button>
          </div>
          <div className="control-group" role="group" aria-label={copy.fontGroup}>
            <button
              type="button"
              className="chip"
              disabled={fontSize <= 12}
              onClick={() => changeFontSize(fontSize - 1)}
            >
              A−
            </button>
            <span className="chip-label">{fontSize}</span>
            <button
              type="button"
              className="chip"
              disabled={fontSize >= 28}
              onClick={() => changeFontSize(fontSize + 1)}
            >
              A+
            </button>
          </div>
          <div className="control-group padding-menu" ref={paddingMenuRef} role="group" aria-label={copy.paddingGroup}>
            <button
              type="button"
              className="chip chip-padding"
              aria-haspopup="dialog"
              aria-expanded={paddingMenuOpen}
              aria-pressed={hasCustomPadding}
              disabled={sourceMode}
              onClick={() => {
                setThemeMenuOpen(false)
                setPaddingMenuOpen((open) => !open)
              }}
            >
              <span>{copy.paddingGroup}</span>
            </button>
            {paddingMenuOpen ? (
              <div className="padding-popover" role="dialog" aria-label={copy.paddingGroup}>
                <div className="padding-presets" role="group" aria-label={copy.paddingGroup}>
                  {PLAYGROUND_PADDING_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="chip padding-preset"
                      aria-pressed={isPaddingPresetActive(preset.value)}
                      onClick={() => setContentPadding({ ...preset.value })}
                    >
                      {copy.paddingPreset(preset.id)}
                    </button>
                  ))}
                </div>
                <div className="padding-grid">
                  {(
                    [
                      ['top', copy.paddingTop],
                      ['bottom', copy.paddingBottom],
                      ['left', copy.paddingLeft],
                      ['right', copy.paddingRight],
                    ] as const
                  ).map(([side, label]) => (
                    <label key={side} className="padding-field">
                      <span className="padding-field-label">{label}</span>
                      <input
                        type="number"
                        min={0}
                        max={160}
                        step={4}
                        inputMode="numeric"
                        aria-label={`${copy.paddingGroup} ${label}`}
                        value={contentPadding[side]}
                        onChange={(event) => updatePaddingSide(side, event.target.value)}
                      />
                      <span className="padding-unit" aria-hidden="true">
                        px
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <div className="control-group theme-menu" ref={themeMenuRef} role="group" aria-label={copy.themeGroup}>
            <button
              type="button"
              className="chip chip-theme"
              aria-label={copy.themeGroup}
              aria-haspopup="menu"
              aria-expanded={themeMenuOpen}
              onClick={() => {
                setPaddingMenuOpen(false)
                setThemeMenuOpen((open) => !open)
              }}
            >
              <span className="theme-swatch" data-scheme={copy.themeScheme(theme)} aria-hidden="true" />
              <span>{copy.themeLabel(theme)}</span>
            </button>
            {themeMenuOpen ? (
              <div className="theme-popover" role="menu">
                {PLAYGROUND_THEME_GROUPS.map((group) => (
                  <div
                    key={group.scheme}
                    className="theme-group"
                    role="group"
                    aria-label={group.scheme === 'light' ? copy.themeLight : copy.themeDark}
                  >
                    <div className="theme-group-label" aria-hidden="true">
                      {group.scheme === 'light' ? copy.themeLight : copy.themeDark}
                    </div>
                    {group.themes.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={theme === item.id}
                        className={`theme-option${theme === item.id ? ' is-active' : ''}`}
                        onClick={() => changeTheme(item.id)}
                      >
                        <span className="theme-check" aria-hidden="true">
                          {theme === item.id ? '✓' : ''}
                        </span>
                        <span className="theme-swatch" data-scheme={item.scheme} aria-hidden="true" />
                        {copy.themeLabel(item.id)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <div className="control-group control-group-export" role="group" aria-label={copy.exportGroup}>
            <button
              type="button"
              className="chip"
              data-state={exportFeedback?.kind === 'markdown' ? exportFeedback.phase : undefined}
              aria-busy={exportFeedback?.kind === 'markdown' && exportFeedback.phase === 'exporting'}
              onClick={() => exportFile('markdown')}
            >
              {exportButtonLabel('markdown', 'MD')}
            </button>
            <button
              type="button"
              className="chip"
              data-state={exportFeedback?.kind === 'html' ? exportFeedback.phase : undefined}
              aria-busy={exportFeedback?.kind === 'html' && exportFeedback.phase === 'exporting'}
              onClick={() => exportFile('html')}
            >
              {exportButtonLabel('html', 'HTML')}
            </button>
            <button
              type="button"
              className="chip"
              data-state={exportFeedback?.kind === 'pdf' ? exportFeedback.phase : undefined}
              aria-busy={exportFeedback?.kind === 'pdf' && exportFeedback.phase === 'exporting'}
              onClick={() => exportFile('pdf')}
            >
              {exportButtonLabel('pdf', 'PDF')}
            </button>
            <button
              type="button"
              className="chip"
              data-state={exportFeedback?.kind === 'image' ? exportFeedback.phase : undefined}
              aria-busy={exportFeedback?.kind === 'image' && exportFeedback.phase === 'exporting'}
              onClick={() => exportFile('image')}
            >
              {exportButtonLabel('image', copy.image)}
            </button>
          </div>
        </div>
      </header>
      <section className="workspace">
        <V5Editor
          key={locale}
          value={markdown}
          onChange={setMarkdown}
          locale={locale}
          theme={theme}
          contentPadding={contentPadding}
          placeholder={copy.placeholder}
          editable={!preview}
          plugins={plugins}
          onReady={(instance) => {
            setEditor(instance)
            setTypography(instance.getPlugin<TypographyApi>('typography')?.api ?? null)
            setExporter(instance.getPlugin<ExportApi>('export')?.api ?? null)
            instance.setTheme(theme)
            instance.setToolbarSticky(toolbarSticky)
            instance.setOutlineSticky(outlineSticky)
          }}
          onUploadImage={(file) =>
            new Promise((resolve) => {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result))
              reader.readAsDataURL(file)
            })
          }
        />
      </section>
      <button
        type="button"
        className={`scroll-top${showScrollTop ? ' is-visible' : ''}`}
        aria-label={copy.backToTop}
        tabIndex={showScrollTop ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path fill="currentColor" d="M12 5.5 5.8 11.7l1.4 1.4L11 9.3V19h2V9.3l3.8 3.8 1.4-1.4z" />
        </svg>
      </button>
    </main>
  )
}
