import {
  applySlashCommand,
  convertTopLevelBlock,
  createState,
  deleteBackward,
  deleteForward,
  findInState,
  indent,
  insertSoftBreak,
  insertText,
  editTable,
  formatBlock,
  moveTableCaret,
  moveTopLevelBlock,
  outdent,
  outline,
  parse,
  pathAt,
  redo,
  replaceAllMatches as replaceEveryMatch,
  replaceCurrentMatch,
  replaceRange,
  resizeImage,
  sortedRange,
  splitBlock,
  toggleMark,
  toggleTask,
  toggleUnderline,
  undo,
  type EditorState,
  type FindOptions,
  type FindQueryResult,
  type FormatCommand,
  type SlashCommand,
  type BlockType,
  type OutlineEntry,
  type TableCommand,
  type TextSelection,
} from '@v5md/core'
import { htmlToMarkdown } from '../convert/html-to-md.js'
import { createOutline, type OutlinePanel } from '../chrome/outline.js'
import { createTableBar, markTableAlign, positionTableBar } from '../chrome/table-bar.js'
import { BUILTIN_COMMAND_IDS, BUILTIN_COMMANDS, BUILTIN_TOOLBAR_IDS } from '../chrome/builtins.js'
import type { ToolbarCommand } from '../chrome/toolbar.js'
import { ToolbarHost } from '../chrome/toolbar-host.js'
import { createFindBar, type FindBar } from '../chrome/find-bar.js'
import { createSlashMenu, matchSlashCommands, type SlashMenu, type SlashMenuItem } from '../chrome/slash-menu.js'
import { BlockChrome, type TopBlock } from '../chrome/block-chrome.js'
import { DEFAULT_LOCALE, getMessages, resolveLocale, type LocaleCode, type LocaleMessages } from '../i18n/index.js'
import { BlockHost } from './blocks.js'
import { copySelectionAsRich } from './clipboard.js'
import { linkActivationHint, linkAnchor, openExternalLink } from './links.js'
import { ImageResize } from './images.js'
import { runShortcut, type KeymapHost } from './keymap.js'
import { PluginHost } from './plugins.js'
import {
  PluginRegistry,
  type ResolveAssetUrl,
  type V5mdCommandContext,
  type V5mdPlugin,
  type V5mdPluginHandle,
  type V5mdPluginState,
} from '../plugin.js'
import { renderDocument } from './render.js'
import { ScrollGuard } from './scroll.js'
import { applyChrome, clearFindHighlight, domPointToOffset, offsetToDomPoint, paintFindHighlight } from './selection.js'
import { ViewportManager, type ViewportMetrics } from './viewport.js'
import { copyRichText, toWechatHtml, type WechatHtmlOptions } from '../convert/wechat.js'
import { DEFAULT_THEME, resolveTheme, type ThemeName } from '../theme/theme.js'

export type EditorLayout = 'auto' | 'desktop' | 'mobile'
export type ToolbarPlacement = 'top' | 'keyboard' | 'none'
export type PaddingValue = number | string

export interface ContentPaddingEdges {
  top?: PaddingValue
  right?: PaddingValue
  bottom?: PaddingValue
  left?: PaddingValue
}

/**
 * Inner padding around the WYSIWYG document (`.v5-doc`).
 * - `number`: applies `Npx` to all four sides (e.g. `0` or `24`)
 * - `string`: CSS padding shorthand (1–4 values, e.g. `'16px 24px'` or `'0'`)
 * - `ContentPaddingEdges`: set individual sides (`top`, `right`, `bottom`, `left`); omitted sides keep defaults
 */
export type ContentPadding = PaddingValue | ContentPaddingEdges

interface NormalizedContentPadding {
  top?: string
  right?: string
  bottom?: string
  left?: string
}

const CONTENT_PADDING_SIDES = ['top', 'right', 'bottom', 'left'] as const

function splitCssTokens(value: string): string[] {
  const tokens: string[] = []
  let depth = 0
  let current = ''
  for (const char of value.trim()) {
    if (char === '(') depth += 1
    else if (char === ')') depth = Math.max(0, depth - 1)
    if (/\s/.test(char) && depth === 0) {
      if (current) {
        tokens.push(current)
        current = ''
      }
    } else {
      current += char
    }
  }
  if (current) tokens.push(current)
  return tokens
}

function formatPaddingValue(value: PaddingValue | undefined): string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? `${value}px` : undefined
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed : undefined
  }
  return undefined
}

function normalizeContentPadding(padding: ContentPadding | null | undefined): NormalizedContentPadding {
  if (padding === null || padding === undefined) return {}
  if (typeof padding === 'number') {
    const value = formatPaddingValue(padding)
    return value ? { top: value, right: value, bottom: value, left: value } : {}
  }
  if (typeof padding === 'string') {
    const tokens = splitCssTokens(padding)
    if (tokens.length === 0) return {}
    if (tokens.length === 1) return { top: tokens[0], right: tokens[0], bottom: tokens[0], left: tokens[0] }
    if (tokens.length === 2) return { top: tokens[0], right: tokens[1], bottom: tokens[0], left: tokens[1] }
    if (tokens.length === 3) return { top: tokens[0], right: tokens[1], bottom: tokens[2], left: tokens[1] }
    return { top: tokens[0], right: tokens[1], bottom: tokens[2], left: tokens[3] }
  }
  const result: NormalizedContentPadding = {}
  for (const side of CONTENT_PADDING_SIDES) {
    const formatted = formatPaddingValue(padding[side])
    if (formatted !== undefined) result[side] = formatted
  }
  return result
}

export interface SelectionToolbarState {
  selection: TextSelection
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
  cursorRect: { top: number; bottom: number; left: number; right: number } | null
}

export interface FindRequest {
  kind: 'find' | 'replace'
}

export interface EditorOptions {
  element: HTMLElement
  value?: string
  placeholder?: string
  /** UI language. Defaults to `zh-CN`. */
  locale?: LocaleCode | string
  /**
   * Visual theme id. Defaults to `paper`.
   * Built-ins: `paper` | `github` | `nord` | `tokyo-night` | `catppuccin` | `one-dark` |
   * `dracula` | `solarized-light` | `solarized-dark` | `catppuccin-latte` |
   * `rose-pine-dawn`. Any other non-empty id is
   * kept as a custom theme as long as matching CSS exists.
   */
  theme?: ThemeName | string
  /** Layout mode. Defaults to `'auto'`. */
  layout?: EditorLayout
  /** Toolbar placement. Defaults to `'top'` on desktop and `'keyboard'` on mobile (or `'none'` if `toolbar: false`). */
  toolbarPlacement?: ToolbarPlacement
  toolbar?: boolean
  outline?: boolean
  /** Pin the toolbar to the top while scrolling. Defaults to false. */
  toolbarSticky?: boolean
  /** Pin the outline while scrolling. Defaults to true. */
  outlineSticky?: boolean
  /** Shows line numbers next to the source in source mode. Defaults to true. */
  lineNumbers?: boolean
  /** Inner padding around the WYSIWYG document (top/right/bottom/left). Does not affect source mode. */
  contentPadding?: ContentPadding
  editable?: boolean
  onChange?: (markdown: string) => void
  onUploadImage?: (file: File) => string | Promise<string>
  /** Handles the image toolbar button. Return false to keep the system file picker. */
  onPickImage?: () => void | false
  onFindRequest?: (request: FindRequest) => void
  /** Intercepts external link opening (return `false` to fall back to default behavior). */
  onOpenLink?: (url: string) => void | false
  /** Intercepts clipboard rich-text writes (e.g., `copyForWechat`). */
  onCopy?: (payload: { html: string; text: string }) => boolean | Promise<boolean>
  /** Fires when caret selection, active formats, or undo/redo availability changes. */
  onSelectionStateChange?: (state: SelectionToolbarState) => void
  /** Fires when visualViewport / soft-keyboard metrics change. */
  onViewportChange?: (metrics: ViewportMetrics) => void
  /** Synchronously resolves relative or host-managed media/image URLs before rendering DOM elements. */
  resolveAssetUrl?: ResolveAssetUrl
  plugins?: V5mdPlugin[]
}

export class Editor {
  private readonly element: HTMLElement
  private readonly options: EditorOptions
  private state: EditorState
  private readonly abort = new AbortController()
  private rendering = false
  private focused = false
  private composing = false
  private compositionSelection: TextSelection | null = null
  private ignoreInsert: string | null = null
  private suppressBreak = false
  private sourceMode = false
  private lineNumbers = true
  private findBar: FindBar | null = null
  private tableBar: HTMLElement | null = null
  private readonly toolbarHost: ToolbarHost
  private outlinePanel: OutlinePanel | null = null
  private toolbarVisible = true
  private outlineVisible = true
  private toolbarSticky = false
  private outlineSticky = true
  private editable = true
  private slash: SlashMenu | null = null
  private slashRange: { from: number; to: number } | null = null
  private readonly blockChrome: BlockChrome
  private readonly imageResize: ImageResize
  private readonly pluginRegistry: PluginRegistry
  private readonly plugins: PluginHost
  private readonly blockHost = new BlockHost()
  private readonly keymap: KeymapHost
  private destroyed = false
  private locale: LocaleCode = DEFAULT_LOCALE
  private messages: LocaleMessages = getMessages(DEFAULT_LOCALE)
  private theme: ThemeName = DEFAULT_THEME
  private contentPadding: NormalizedContentPadding = {}
  private layoutOption: EditorLayout = 'auto'
  private resolvedLayout: 'desktop' | 'mobile' = 'desktop'
  private toolbarPlacementOption?: ToolbarPlacement
  private savedSelection: TextSelection | null = null
  private linkPopover: HTMLElement | null = null
  private mobileContextBar: HTMLElement | null = null
  private mobileContextDismissed = false
  private readonly viewport: ViewportManager
  private readonly scrollGuard: ScrollGuard
  private lastSelectionStateJson = ''

  constructor(options: EditorOptions) {
    this.options = options
    this.element = options.element
    this.locale = resolveLocale(options.locale)
    this.messages = getMessages(this.locale)
    this.theme = resolveTheme(options.theme)
    this.contentPadding = normalizeContentPadding(options.contentPadding)
    this.layoutOption = options.layout ?? 'auto'
    this.toolbarPlacementOption = options.toolbarPlacement
    this.resolvedLayout = this.resolveLayout()
    if (options.placeholder === undefined) this.options.placeholder = this.messages.placeholder
    this.toolbarVisible = options.toolbar !== false
    this.outlineVisible = options.outline !== false
    this.toolbarSticky = options.toolbarSticky === true
    this.outlineSticky = options.outlineSticky !== false
    this.lineNumbers = options.lineNumbers !== false
    this.editable = options.editable !== false
    this.viewport = new ViewportManager({
      host: this.element,
      onChange: (metrics) => {
        this.options.onViewportChange?.(metrics)
        if (this.focused && metrics.keyboardOpen) this.ensureCaretVisible()
        if (this.slash?.isOpen()) this.updateSlash()
      },
    })
    this.scrollGuard = new ScrollGuard(() => this.surface())
    this.pluginRegistry = new PluginRegistry(BUILTIN_COMMAND_IDS, BUILTIN_TOOLBAR_IDS)
    this.plugins = new PluginHost(this.pluginRegistry, {
      context: () => this.createCommandContext(),
      changed: () => this.toolbarHost.refresh(),
      hasToolbar: () => this.toolbarHost.element.isConnected,
      onActivate: (plugin) => this.blockHost.registerPlugin(plugin),
      onDispose: (name) => {
        this.blockHost.unregisterPlugin(name)
        if (!this.destroyed) this.render()
      },
    })
    this.toolbarHost = new ToolbarHost({
      pluginItems: () => this.pluginRegistry.allToolbarItems(),
      onCommand: (command) => this.onToolbarCommand(command),
      onImage: (file) => this.insertImageFile(file),
      onPickImage: () => {
        const pick = this.options.onPickImage
        if (!pick) return false
        return pick() !== false
      },
      state: () => this.getPluginState(),
      messages: this.messages,
    })
    for (const plugin of options.plugins ?? []) this.pluginRegistry.install(plugin)
    this.state = createState(options.value ?? '')
    this.blockChrome = new BlockChrome({
      host: this.element,
      isEnabled: () => this.editable && !this.sourceMode && this.resolvedLayout !== 'mobile',
      isFocused: () => this.focused,
      getDoc: () => this.state.doc,
      getCaret: () => this.state.selection.head,
      blocks: () => this.topBlocks(),
      onMove: (source, target, side) => this.moveBlock(source, target, side),
      onAction: (action) => this.runBlockAction(action),
      messages: this.messages,
    })
    this.imageResize = new ImageResize({
      host: this.element,
      isEnabled: () => this.editable,
      onResize: (width, height) => {
        this.focused = true
        this.commit(resizeImage(this.state, width, height))
      },
    })
    this.keymap = {
      isEditable: () => this.editable,
      isSourceMode: () => this.sourceMode,
      requestFind: (kind) => {
        if (this.options.onFindRequest) this.options.onFindRequest({ kind })
        else this.openFind()
      },
      undo: () => this.undo(),
      redo: () => this.redo(),
      format: (command) => this.format(command),
      toggleMark: (mark) => {
        if (mark === 'bold') this.toggleBold()
        else if (mark === 'italic') this.toggleItalic()
        else if (mark === 'code') this.toggleCode()
        else if (mark === 'strikethrough') this.toggleStrikethrough()
        else if (mark === 'highlight') this.toggleHighlight()
        else this.toggleUnderline()
      },
      toggleSourceMode: () => this.toggleSourceMode(),
      insertSourceIndent: () => this.commit(insertText(this.state, '  ')),
      tab: (shift) => {
        const moved = moveTableCaret(this.state, shift ? -1 : 1)
        if (moved) this.commit(moved)
        else this.commit(shift ? outdent(this.state) : indent(this.state))
      },
      enter: (shift) => {
        this.suppressBreak = true
        queueMicrotask(() => {
          this.suppressBreak = false
        })
        if (this.sourceMode) this.commit(insertText(this.state, '\n'))
        else this.commit(shift ? insertSoftBreak(this.state) : splitBlock(this.state))
      },
    }
    this.prepare()
    this.mountChrome()
    this.syncStickyChrome()
    for (const registration of this.pluginRegistry.list()) this.plugins.activate(registration)
    this.render({ preserveScroll: false })
    this.listen()
  }

  getMarkdown(): string {
    return this.state.doc
  }

  getHostElement(): HTMLElement {
    return this.element
  }

  getContentElement(): HTMLElement {
    return this.surface()
  }

  getPluginState(): V5mdPluginState {
    return {
      markdown: this.state.doc,
      selection: { ...this.state.selection },
      path: pathAt(parse(this.state.doc), this.state.selection.head, this.state.doc.length),
      editable: this.editable,
      sourceMode: this.sourceMode,
      findOpen: this.findBar?.isOpen() ?? false,
      toolbarVisible: this.toolbarVisible,
      outlineVisible: this.outlineVisible,
    }
  }

  insertText(text: string): boolean {
    if (!this.editable) return false
    const next = insertText(this.state, text)
    if (next === this.state) return false
    this.commit(next)
    return true
  }

  replaceSelection(text: string): boolean {
    if (!this.editable) return false
    const { from, to } = sortedRange(this.state.selection)
    const next = replaceRange(this.state, from, to, text)
    if (next === this.state) return false
    this.commit(next)
    return true
  }

  wrapSelection(before: string, after = before): boolean {
    if (!this.editable) return false
    const { from, to } = sortedRange(this.state.selection)
    const selected = this.state.doc.slice(from, to)
    const next = replaceRange(this.state, from, to, before + selected + after)
    if (next === this.state) return false
    const anchor = from + before.length
    this.commit({ ...next, selection: { anchor, head: anchor + selected.length } })
    return true
  }

  use<T = undefined>(plugin: V5mdPlugin<T>): V5mdPluginHandle<T> {
    if (this.destroyed) throw new Error('v5md editor has been destroyed')
    const existing = this.pluginRegistry.get(plugin.name)
    if (existing) {
      if (existing.plugin !== plugin) {
        throw new Error(`v5md plugin "${plugin.name}" is already installed with a different instance`)
      }
      const handle = this.plugins.handle<T>(plugin.name)
      if (handle) return handle
    }
    const registration = this.pluginRegistry.install(plugin)
    try {
      const handle = this.plugins.activate(registration)
      this.toolbarHost.refresh()
      this.render()
      return handle
    } catch (error) {
      this.pluginRegistry.remove(plugin.name)
      throw error
    }
  }

  getPlugin<T = undefined>(name: string): V5mdPluginHandle<T> | undefined {
    return this.plugins.handle<T>(name)
  }

  async runCommand<T = unknown>(id: string, ...args: unknown[]): Promise<T> {
    if (this.destroyed) throw new Error('v5md editor has been destroyed')
    const builtin = BUILTIN_COMMANDS[id as ToolbarCommand]
    if (builtin) {
      return (await builtin.run(this.createCommandContext(), ...args)) as T
    }
    const found = this.pluginRegistry.findCommand(id)
    if (!found) throw new Error(`Unknown v5md command: ${id}`)
    const state = this.getPluginState()
    if (found.command.isEnabled && !found.command.isEnabled(state)) return undefined as T
    return (await found.command.run(this.createCommandContext(), ...args)) as T
  }

  setMarkdown(markdown: string): void {
    const next = createState(markdown)
    if (next.doc === this.state.doc) return
    const offset = Math.min(this.state.selection.head, next.doc.length)
    this.state = { doc: next.doc, selection: { anchor: offset, head: offset }, history: next.history }
    this.hideSlash()
    this.blockChrome.hide()
    this.render({ preserveScroll: false })
  }

  focus(): void {
    this.clearFindHit()
    this.focusSurface()
    this.restoreSelection()
  }

  focusAt(offset: number): void {
    const clamped = Math.max(0, Math.min(offset, this.state.doc.length))
    this.state = { ...this.state, selection: { anchor: clamped, head: clamped } }
    this.blockChrome.reset()
    this.focused = true
    this.rendering = true
    this.focusSurface()
    this.render({ preserveScroll: false })
    this.scrollSelectionIntoView()
  }

  getOutline(): OutlineEntry[] {
    return outline(this.state.doc)
  }

  isSourceMode(): boolean {
    return this.sourceMode
  }

  setSourceMode(enabled: boolean): void {
    if (this.sourceMode === enabled) return
    this.sourceMode = enabled
    this.element.classList.toggle('v5-source-mode', enabled)
    this.render()
  }

  toggleSourceMode(): void {
    this.setSourceMode(!this.sourceMode)
  }

  isLineNumbersVisible(): boolean {
    return this.lineNumbers
  }

  setLineNumbersVisible(visible: boolean): void {
    if (this.lineNumbers === visible) return
    this.lineNumbers = visible
    if (this.sourceMode) this.render()
  }

  openFind(): void {
    if (!this.findBar) {
      this.findBar = createFindBar({
        onNext: () => this.findNext(),
        onPrevious: () => this.findPrevious(),
        onReplace: () => this.replaceNext(),
        onReplaceAll: () => this.replaceAll(),
        onOptionsChange: () => this.findNext(this.findBar?.query.value ?? '', false),
        onClose: () => {
          this.syncStickyChrome()
          this.focusSurface()
        },
        messages: this.messages,
      })
    }
    this.findBar.open(this.element)
    this.syncStickyChrome()
  }

  getLocale(): LocaleCode {
    return this.locale
  }

  getTheme(): ThemeName {
    return this.theme
  }

  /** Switches the visual theme via `data-theme` on the editor root. */
  setTheme(theme: ThemeName | string): void {
    const next = resolveTheme(theme)
    if (next === this.theme) return
    this.theme = next
    this.options.theme = next
    this.applyTheme()
  }

  /** Returns the current custom WYSIWYG document padding overrides (omitted sides use theme defaults). */
  getContentPadding(): ContentPaddingEdges {
    return { ...this.contentPadding }
  }

  /**
   * Sets the inner padding around the WYSIWYG document (`.v5-doc`).
   * Pass `null` or `undefined` to restore theme defaults. Does not affect source mode.
   */
  setContentPadding(padding: ContentPadding | null | undefined): void {
    const next = normalizeContentPadding(padding)
    if (CONTENT_PADDING_SIDES.every((side) => next[side] === this.contentPadding[side])) return
    this.contentPadding = next
    this.options.contentPadding = padding ?? undefined
    this.applyContentPadding()
  }

  /** Switches built-in chrome strings. Plugin labels keep whatever they registered with. */
  setLocale(locale: LocaleCode | string): void {
    const next = resolveLocale(locale)
    if (next === this.locale) return
    this.locale = next
    this.messages = getMessages(next)
    this.options.locale = next
    this.element.lang = next
    this.toolbarHost.setMessages(this.messages)
    this.findBar?.setMessages(this.messages)
    this.outlinePanel?.setMessages(this.messages)
    this.blockChrome.setMessages(this.messages)
    this.tableBar?.remove()
    this.tableBar = null
    if (this.options.placeholder === undefined || this.isDefaultPlaceholder(this.options.placeholder)) {
      this.options.placeholder = this.messages.placeholder
    }
    this.refreshLinkHints()
    this.render()
  }

  private isDefaultPlaceholder(value: string): boolean {
    return value === getMessages('zh-CN').placeholder || value === getMessages('en').placeholder
  }

  findNextMatch(query: string, options: FindOptions = {}, direction: 1 | -1 = 1, advance = true): FindQueryResult {
    if (!query) {
      this.clearFindHit()
      return { hit: null, error: null }
    }
    const located = findInState(this.state, query, direction, options, advance)
    if (!located.result.hit) {
      this.clearFindHit()
      return located.result
    }
    this.revealFind(located.state)
    return located.result
  }

  replaceNextMatch(query: string, replacement: string, options: FindOptions = {}): FindQueryResult {
    const replaced = replaceCurrentMatch(this.state, query, replacement, options)
    if (replaced.state === this.state) {
      this.clearFindHit()
      return replaced.result
    }
    this.revealFind(replaced.state)
    return replaced.result
  }

  replaceAllMatches(query: string, replacement: string, options: FindOptions = {}): FindQueryResult {
    const replaced = replaceEveryMatch(this.state, query, replacement, options)
    if (replaced.state === this.state) {
      this.clearFindHit()
      return replaced.result
    }
    this.revealFind(replaced.state)
    return replaced.result
  }

  selectFindMatch(from: number, to: number): void {
    const end = this.state.doc.length
    const start = Math.max(0, Math.min(from, end))
    const stop = Math.max(start, Math.min(to, end))
    this.revealFind({ ...this.state, selection: { anchor: start, head: stop } })
  }

  findNext(query = this.findBar?.query.value ?? '', advance = true): boolean {
    // Keep focus in the find bar when it drove the search; revealFind restores outside focus.
    const result = this.findNextMatch(query, this.findBarOptions(), 1, advance)
    this.reportFindStatus(query, result)
    return result.hit !== null
  }

  findPrevious(query = this.findBar?.query.value ?? '', advance = true): boolean {
    const result = this.findNextMatch(query, this.findBarOptions(), -1, advance)
    this.reportFindStatus(query, result)
    return result.hit !== null
  }

  replaceNext(query = this.findBar?.query.value ?? '', replacement = this.findBar?.replacement.value ?? ''): void {
    const result = this.replaceNextMatch(query, replacement, this.findBarOptions())
    this.reportFindStatus(query, result)
  }

  replaceAll(query = this.findBar?.query.value ?? '', replacement = this.findBar?.replacement.value ?? ''): void {
    const result = this.replaceAllMatches(query, replacement, this.findBarOptions())
    this.reportFindStatus(query, result)
  }

  private findBarOptions(): FindOptions {
    return this.findBar?.getOptions() ?? {}
  }

  private reportFindStatus(query: string, result: FindQueryResult): void {
    if (!this.findBar) return
    if (!query) {
      this.findBar.setStatus('')
      return
    }
    if (result.error) {
      this.findBar.setStatus(result.error)
      return
    }
    if (!result.hit) {
      this.findBar.setStatus(this.messages.find.noResults)
      return
    }
    this.findBar.setStatus(`${result.hit.index}/${result.hit.total}`)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const registration of [...this.pluginRegistry.list()].reverse()) {
      this.plugins.dispose(registration.plugin.name, true)
    }
    this.blockHost.destroyAll()
    this.toolbarHost.destroy()
    this.viewport.destroy()
    this.scrollGuard.destroy()
    this.abort.abort()
    this.hideSlash()
    this.hideLinkPopover()
    this.hideMobileContextBar()
    this.blockChrome.destroy()
    this.findBar?.destroy()
    this.findBar = null
    this.element.replaceChildren()
    this.element.contentEditable = 'false'
    for (const side of CONTENT_PADDING_SIDES) {
      this.element.style.removeProperty(`--v5-doc-padding-${side}`)
    }
  }

  toggleBold(): void {
    this.commit(toggleMark(this.state, '**'))
  }

  toggleItalic(): void {
    this.commit(toggleMark(this.state, '*'))
  }

  toggleCode(): void {
    this.commit(toggleMark(this.state, '`'))
  }

  toggleStrikethrough(): void {
    this.commit(toggleMark(this.state, '~~'))
  }

  toggleHighlight(): void {
    this.commit(toggleMark(this.state, '=='))
  }

  toggleUnderline(): void {
    this.commit(toggleUnderline(this.state))
  }

  format(command: FormatCommand): void {
    this.focused = true
    this.focusSurface()
    this.commit(formatBlock(this.state, command))
  }

  insertImageFile(file: File): void {
    this.focused = true
    void this.insertImage(file)
  }

  insertImageUrl(url: string, alt = ''): void {
    const target = url.trim()
    if (!target || this.abort.signal.aborted) return
    this.focused = true
    this.focusSurface()
    const label = alt.replace(/[[\]\r\n]/g, '').trim()
    this.commit(insertText(this.state, `![${label}](${target})`))
  }

  getWechatHtml(options?: WechatHtmlOptions): string {
    return toWechatHtml(this.state.doc, options)
  }

  async copyForWechat(): Promise<boolean> {
    const html = toWechatHtml(this.state.doc)
    const copied = this.options.onCopy
      ? await this.options.onCopy({ html, text: html })
      : await copyRichText(html, html)
    this.toolbarHost.flash(copied)
    return copied
  }

  getLayout(): 'desktop' | 'mobile' {
    return this.resolvedLayout
  }

  setLayout(layout: EditorLayout): void {
    this.layoutOption = layout
    const next = this.resolveLayout()
    if (next === this.resolvedLayout) return
    this.resolvedLayout = next
    this.element.dataset.layout = next
    this.element.dataset.toolbarPlacement = this.effectiveToolbarPlacement()
    this.toolbarHost.setHidden(this.effectiveToolbarPlacement() === 'none')
    this.toolbarHost.refresh()
    this.syncStickyChrome()
    if (next === 'mobile') this.blockChrome.hide()
    this.syncChrome()
  }

  canUndo(): boolean {
    return this.state.history.undos.length > 0
  }

  canRedo(): boolean {
    return this.state.history.redos.length > 0
  }

  blur(): void {
    this.surface().blur()
  }

  saveSelection(): TextSelection {
    this.savedSelection = { ...this.state.selection }
    return { ...this.savedSelection }
  }

  restoreSavedSelection(saved?: TextSelection): void {
    const target = saved ?? this.savedSelection
    if (target) {
      const length = this.state.doc.length
      this.state = {
        ...this.state,
        selection: {
          anchor: Math.max(0, Math.min(target.anchor, length)),
          head: Math.max(0, Math.min(target.head, length)),
        },
      }
    }
    this.focused = true
    this.focusSurface()
    this.syncChrome()
    this.restoreSelection()
  }

  getSelectionState(): SelectionToolbarState {
    const path = pathAt(parse(this.state.doc), this.state.selection.head, this.state.doc.length)
    const formats: string[] = []
    let headingLevel: number | null = null
    let inTable = false
    let inImage = false
    let tableAlign: 'left' | 'center' | 'right' | null = null
    let orderedList: boolean | null = null
    let taskList = false

    for (const node of path) {
      if (node.type === 'strong') formats.push('bold')
      else if (node.type === 'emphasis') formats.push('italic')
      else if (node.type === 'underline') formats.push('underline')
      else if (node.type === 'inlineCode') formats.push('inlineCode')
      else if (node.type === 'strikethrough') formats.push('strike')
      else if (node.type === 'highlight') formats.push('highlight')
      else if (node.type === 'link') formats.push('link')
      else if (node.type === 'image') {
        inImage = true
        formats.push('image')
      } else if (node.type === 'inlineMath') formats.push('inlineMath')
      else if (node.type === 'math') formats.push('math')
      else if (node.type === 'code') formats.push('code')
      else if (node.type === 'blockquote') formats.push('quote')
      else if (node.type === 'heading' && node.depth) {
        headingLevel = node.depth
        if (node.depth >= 1 && node.depth <= 3) formats.push(`heading${node.depth}`)
      } else if (node.type === 'list') {
        orderedList = Boolean(node.ordered)
      } else if (node.type === 'listItem' && typeof node.checked === 'boolean') {
        taskList = true
      } else if (node.type === 'table') {
        inTable = true
      }
    }

    if (taskList) formats.push('taskList')
    else if (orderedList === true) formats.push('orderedList')
    else if (orderedList === false) formats.push('bulletList')

    if (inTable) {
      formats.push('table')
      const tableNode = path.find((node) => node.type === 'table')
      const rowNode = path.find((node) => node.type === 'tableRow')
      const cellNode = path.find((node) => node.type === 'tableCell')
      if (tableNode && rowNode && cellNode) {
        const cells = rowNode.children.filter((child) => child.type === 'tableCell')
        const column = cells.indexOf(cellNode)
        const raw = column >= 0 ? tableNode.align?.[column] : undefined
        tableAlign = raw === 'center' || raw === 'right' ? raw : 'left'
      } else {
        tableAlign = 'left'
      }
    }

    return {
      selection: { ...this.state.selection },
      formats: [...new Set(formats)],
      headingLevel,
      inTable,
      inImage,
      tableAlign,
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
      editable: this.editable,
      sourceMode: this.sourceMode,
      focused: this.focused,
      cursorRect: this.measureCursorRect(),
    }
  }

  runTableCommand(command: TableCommand): boolean {
    if (!this.editable || this.sourceMode) return false
    const next = editTable(this.state, command)
    if (next === this.state) return false
    this.focused = true
    this.commit(next)
    return true
  }

  resizeSelectedImage(width: number, height?: number): boolean {
    if (!this.editable || this.sourceMode) return false
    const clamped = Math.min(4096, Math.max(16, Math.round(width)))
    const next = resizeImage(this.state, clamped, height)
    if (next === this.state) return false
    this.focused = true
    this.commit(next)
    return true
  }

  resizeSelectedImagePercent(percent: 50 | 75 | 100): boolean {
    const surfaceWidth = this.surface().clientWidth
    const baseWidth = surfaceWidth > 32 ? surfaceWidth - 32 : 360
    const targetWidth = Math.round((baseWidth * percent) / 100)
    return this.resizeSelectedImage(targetWidth)
  }

  runBlockCommand(action: string): boolean {
    if (!this.editable || this.sourceMode) return false
    const offset = this.state.selection.head
    const block = this.topBlocks().find(
      (node) => node.end > node.start && node.type !== 'yaml' && node.start <= offset && offset <= node.end,
    )
    const source = this.blockChrome.currentSource() ?? block?.start ?? null
    if (source === null) return false
    const before = this.state.doc
    this.runBlockAction(action, source)
    return this.state.doc !== before
  }

  isToolbarVisible(): boolean {
    return this.toolbarVisible
  }

  setToolbarVisible(visible: boolean): void {
    this.toolbarVisible = visible
    this.element.dataset.toolbarPlacement = this.effectiveToolbarPlacement()
    this.toolbarHost.setHidden(!visible || this.effectiveToolbarPlacement() === 'none')
    this.syncStickyChrome()
  }

  isOutlineVisible(): boolean {
    return this.outlineVisible
  }

  setOutlineVisible(visible: boolean): void {
    this.outlineVisible = visible
    if (this.outlinePanel) this.outlinePanel.element.hidden = !visible
  }

  isToolbarSticky(): boolean {
    return this.toolbarSticky
  }

  setToolbarSticky(sticky: boolean): void {
    this.toolbarSticky = sticky
    this.syncStickyChrome()
  }

  isOutlineSticky(): boolean {
    return this.outlineSticky
  }

  setOutlineSticky(sticky: boolean): void {
    this.outlineSticky = sticky
    this.syncStickyChrome()
  }

  setEditable(enabled: boolean): void {
    if (this.editable === enabled) return
    this.editable = enabled
    if (!enabled) {
      this.hideSlash()
      this.blockChrome.hide()
      this.clearChrome()
    }
    this.element.classList.toggle('v5-preview', !enabled)
    this.syncSurface()
    this.refreshLinkHints()
  }

  private refreshLinkHints(): void {
    const next = linkActivationHint(!this.editable, undefined, undefined, this.messages)
    const previous = linkActivationHint(this.editable, undefined, undefined, this.messages)
    const suffix = ` — ${previous}`
    for (const anchor of this.element.querySelectorAll<HTMLAnchorElement>('a.v5-link[href]')) {
      if (anchor.title === previous) anchor.title = next
      else if (anchor.title.endsWith(suffix)) anchor.title = `${anchor.title.slice(0, -suffix.length)} — ${next}`
    }
  }

  setPlaceholder(placeholder: string): void {
    if ((this.options.placeholder ?? '') === placeholder) return
    this.options.placeholder = placeholder
    const doc = this.element.querySelector<HTMLElement>('.v5-doc')
    if (doc) doc.dataset.placeholder = placeholder
    this.element.dataset.placeholder = placeholder
  }

  undo(): void {
    this.commit(undo(this.state))
  }

  redo(): void {
    this.commit(redo(this.state))
  }

  moveBlock(sourceStart: number, targetStart: number, side: 'before' | 'after'): void {
    this.commit(moveTopLevelBlock(this.state, sourceStart, targetStart, side))
    this.blockChrome.hide()
  }

  private prepare(): void {
    this.element.classList.add('v5md')
    this.element.lang = this.locale
    this.applyTheme()
    this.applyContentPadding()
    this.resolvedLayout = this.resolveLayout()
    this.element.dataset.layout = this.resolvedLayout
    this.element.dataset.toolbarPlacement = this.effectiveToolbarPlacement()
    this.element.classList.toggle('v5-preview', !this.editable)
    // The shell stacks chrome above `.v5-body` (a row flexbox holding outline
    // and document). A contenteditable flex container turns IME composition
    // into sibling flex items, so uncommitted text sits beside the placeholder.
    // Edit the document itself.
    this.element.contentEditable = 'false'
    this.element.translate = false
    this.syncStickyChrome()
    this.syncSurface()
  }

  private applyTheme(): void {
    this.element.dataset.theme = this.theme
  }

  private applyContentPadding(): void {
    for (const side of CONTENT_PADDING_SIDES) {
      const value = this.contentPadding[side]
      if (value !== undefined) this.element.style.setProperty(`--v5-doc-padding-${side}`, value)
      else this.element.style.removeProperty(`--v5-doc-padding-${side}`)
    }
  }

  private syncStickyChrome(): void {
    this.element.classList.toggle('v5-toolbar-sticky', this.toolbarSticky)
    this.element.classList.toggle('v5-outline-sticky', this.outlineSticky)
    const findOpen = this.findBar?.isOpen() ?? false
    this.element.classList.toggle('v5-find-open', findOpen)
    const findHeight = findOpen && this.findBar ? this.findBar.element.offsetHeight || 46 : 0
    this.element.style.setProperty('--v5-sticky-find-height', `${findHeight}px`)
    const toolbar = this.toolbarHost.element
    if (this.toolbarSticky) {
      if (!this.toolbarVisible || toolbar.hidden) {
        this.element.style.setProperty('--v5-sticky-toolbar-height', '0px')
      } else if (toolbar.isConnected) {
        this.element.style.setProperty('--v5-sticky-toolbar-height', `${toolbar.offsetHeight || 43}px`)
      }
    } else {
      this.element.style.removeProperty('--v5-sticky-toolbar-height')
    }
  }

  private surface(): HTMLElement {
    const doc = this.element.querySelector('.v5-doc')
    return doc instanceof HTMLElement ? doc : this.element
  }

  private focusSurface(): void {
    this.surface().focus({ preventScroll: true })
  }

  private syncSurface(): void {
    const doc = this.element.querySelector('.v5-doc')
    if (!(doc instanceof HTMLElement)) return
    doc.contentEditable = this.editable ? 'true' : 'false'
    if (this.editable) doc.removeAttribute('tabindex')
    else doc.tabIndex = 0
    doc.spellcheck = false
    doc.autocapitalize = 'off'
    if (this.editable) {
      doc.setAttribute('role', 'textbox')
      doc.setAttribute('aria-multiline', 'true')
      doc.removeAttribute('aria-readonly')
    } else {
      doc.setAttribute('role', 'document')
      doc.removeAttribute('aria-multiline')
      doc.setAttribute('aria-readonly', 'true')
    }
    doc.translate = false
    if (!this.composing) doc.classList.remove('v5-composing')
    this.element.removeAttribute('role')
    this.element.removeAttribute('aria-multiline')
  }

  private mountChrome(): void {
    this.outlinePanel = createOutline((start) => {
      this.focusAt(start)
      if (this.resolvedLayout === 'mobile') this.setOutlineVisible(false)
    }, this.messages)
    this.outlinePanel.element.hidden = !this.outlineVisible
    const doc = document.createElement('div')
    doc.className = 'v5-doc'
    const body = document.createElement('div')
    body.className = 'v5-body'
    body.append(this.outlinePanel.element, doc)
    this.element.append(this.toolbarHost.element, body)
    this.toolbarHost.mount(this.toolbarVisible && this.effectiveToolbarPlacement() !== 'none')
  }

  private onToolbarCommand(command: string): void {
    if (command === 'image') return
    void this.runCommand(command).catch((error) => {
      console.error(`[v5md] command "${command}" failed`, error)
    })
  }

  private createCommandContext(): V5mdCommandContext {
    return {
      editor: this,
      host: this.element,
      state: this.getPluginState(),
      insertText: (text) => this.insertText(text),
      replaceSelection: (text) => this.replaceSelection(text),
      wrapSelection: (before, after) => this.wrapSelection(before, after),
      focus: () => this.focus(),
    }
  }

  private listen(): void {
    const { signal } = this.abort
    this.element.addEventListener('beforeinput', this.onBeforeInput, { signal })
    this.element.addEventListener('keydown', this.onKeyDown, { signal })
    this.element.addEventListener('paste', this.onPaste, { signal })
    this.element.addEventListener('copy', this.onCopy, { signal })
    this.element.addEventListener('cut', this.onCut, { signal })
    this.element.addEventListener('compositionstart', this.onCompositionStart, { signal })
    this.element.addEventListener('compositionend', this.onCompositionEnd, { signal })
    this.element.addEventListener('mousedown', this.onMouseDown, { signal })
    this.element.addEventListener('mouseover', this.onHoverBlock, { signal })
    this.element.addEventListener('dragstart', this.onDragStart, { signal })
    this.element.addEventListener('dragover', this.onDragOver, { signal })
    this.element.addEventListener('drop', this.onDrop, { signal })
    this.element.addEventListener('dragend', this.onDragEnd, { signal })
    this.element.addEventListener('click', this.onClick, { signal })
    this.element.addEventListener('contextmenu', this.onContextMenu, { signal })
    this.element.addEventListener('input', this.onInput, { signal })
    this.surface().addEventListener('focus', this.onFocus, { signal })
    this.surface().addEventListener('blur', this.onBlur, { signal })
    document.addEventListener('selectionchange', this.onSelectionChange, { signal })
    this.element.addEventListener('scroll', () => this.positionTableBar(), { signal })
    document.addEventListener('scroll', () => this.positionTableBar(), { signal, capture: true })
    document.addEventListener('pointerdown', this.onPointerDown, { signal, capture: true })
    this.element.addEventListener('pointerdown', this.onImagePointerDown, { signal })
    document.addEventListener('pointermove', this.onImagePointerMove, { signal })
    document.addEventListener('pointerup', this.onImagePointerUp, { signal })
    document.addEventListener('pointercancel', this.onImagePointerUp, { signal })
  }

  private commit(next: EditorState, allowReadOnly = false): void {
    if (!allowReadOnly && !this.editable && next.doc !== this.state.doc) return
    const changed = next.doc !== this.state.doc
    this.clearFindHit()
    this.state = next
    this.render()
    if (changed) this.options.onChange?.(this.state.doc)
  }

  private revealFind(next: EditorState): void {
    if (!this.editable && next.doc !== this.state.doc) return
    const previous = document.activeElement
    const changed = next.doc !== this.state.doc
    this.state = next
    this.focused = true
    this.render({ preserveScroll: false })
    this.scrollSelectionIntoView()
    this.paintFindHit()
    if (changed) this.options.onChange?.(this.state.doc)
    this.restoreOutsideFocus(previous)
  }

  private restoreOutsideFocus(previous: Element | null): void {
    if (!(previous instanceof HTMLElement)) return
    const surface = this.surface()
    if (previous === surface || surface.contains(previous)) return
    previous.focus({ preventScroll: true })
  }

  private paintFindHit(): void {
    const { from, to } = sortedRange(this.state.selection)
    paintFindHighlight(this.element, from, to)
  }

  private clearFindHit(): void {
    clearFindHighlight()
  }

  private render(options: { preserveScroll?: boolean } = {}): void {
    this.rendering = true
    let scrollSnapshot: ReturnType<ScrollGuard['capture']> = null
    let restored = false
    try {
      this.prepare()
      scrollSnapshot = this.scrollGuard.capture(options.preserveScroll !== false)
      const active = document.activeElement === this.surface()
      const chromeFocused = this.isChromeTarget(document.activeElement)
      renderDocument(
        this.element,
        {
          doc: this.state.doc,
          head: this.state.selection.head,
          anchor: this.state.selection.anchor,
          placeholder: this.options.placeholder,
          sourceMode: this.sourceMode,
          lineNumbers: this.lineNumbers,
          linkHint: linkActivationHint(!this.editable, undefined, undefined, this.messages),
          editable: this.editable,
          blocks: this.blockHost,
          messages: this.messages,
          resolveAssetUrl: this.options.resolveAssetUrl,
        },
        parse(this.state.doc),
      )
      this.blockHost.afterRender()
      this.findBar?.attach(this.element)
      this.syncStickyChrome()
      this.outlinePanel?.update(this.getOutline())
      if (this.focused || active) {
        this.syncChrome()
      } else {
        this.toolbarHost.sync()
        this.updateSlash()
        this.blockChrome.position()
      }
      if (active) this.focusSurface()
      // Restoring the model selection into the surface steals focus from the find bar / toolbar.
      if (!chromeFocused) this.restoreSelection()
      this.scrollGuard.restore(scrollSnapshot)
      restored = true
    } finally {
      if (!restored && scrollSnapshot) this.scrollGuard.release()
      this.rendering = false
    }
  }

  /** True when the event / focus lives in chrome mounted inside `.v5md` (find bar, toolbar, …). */
  private isChromeTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false
    if (this.findBar?.element.contains(target)) return true
    if (this.toolbarHost.element.contains(target)) return true
    if (this.outlinePanel?.element.contains(target)) return true
    if (this.tableBar?.contains(target)) return true
    if (this.slash?.element.contains(target)) return true
    if (this.linkPopover?.contains(target)) return true
    if (this.mobileContextBar?.contains(target)) return true
    if (this.blockChrome.owns(target)) return true
    return false
  }

  private restoreSelection(): void {
    const head = offsetToDomPoint(this.element, this.state.selection.head)
    const anchor =
      this.state.selection.anchor === this.state.selection.head
        ? head
        : offsetToDomPoint(this.element, this.state.selection.anchor)
    const selection = document.getSelection()
    if (!head || !anchor || !selection) return
    try {
      selection.setBaseAndExtent(anchor.node, anchor.offset, head.node, head.offset)
    } catch {
      // The browser rejects a caret inside a hidden marker. Chrome stays on the model offset.
    }
  }

  private scrollSelectionIntoView(): void {
    this.scrollGuard.release()
    const scroll = () => {
      const point = offsetToDomPoint(this.element, this.state.selection.head)
      const node = point?.node
      const host = node instanceof HTMLElement ? node : node?.parentElement
      host
        ?.closest<HTMLElement>('[data-block], .v5-source-line')
        ?.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
    scroll()
    requestAnimationFrame(scroll)
  }

  private onBeforeInput = (event: InputEvent) => {
    // Find bar / toolbar inputs sit inside `.v5md`; their beforeinput must not edit the doc.
    if (this.isChromeTarget(event.target)) return
    if (!this.editable) {
      event.preventDefault()
      return
    }
    if (this.composing || event.isComposing) return
    const type = event.inputType
    if (type === 'insertCompositionText' || type === 'deleteCompositionText' || type === 'deleteByComposition') return
    if (type === 'insertText' && event.data && event.data === this.ignoreInsert) {
      event.preventDefault()
      this.ignoreInsert = null
      return
    }
    if ((type === 'insertParagraph' || type === 'insertLineBreak') && this.suppressBreak) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    if (type === 'insertText') this.commit(insertText(this.state, event.data ?? ''))
    else if (type === 'insertReplacementText') {
      const targetRange = event.getTargetRanges?.()[0]
      const from = targetRange
        ? domPointToOffset(this.element, targetRange.startContainer, targetRange.startOffset)
        : null
      const to = targetRange ? domPointToOffset(this.element, targetRange.endContainer, targetRange.endOffset) : null
      if (from != null && to != null) {
        this.commit(replaceRange(this.state, Math.min(from, to), Math.max(from, to), event.data ?? ''))
      } else {
        this.commit(insertText(this.state, event.data ?? ''))
      }
    } else if (type === 'deleteWordBackward' || type === 'deleteSoftLineBackward') {
      const targetRange = event.getTargetRanges?.()[0]
      const from = targetRange
        ? domPointToOffset(this.element, targetRange.startContainer, targetRange.startOffset)
        : null
      const to = targetRange ? domPointToOffset(this.element, targetRange.endContainer, targetRange.endOffset) : null
      if (from != null && to != null && from !== to) {
        this.commit(replaceRange(this.state, Math.min(from, to), Math.max(from, to), ''))
      } else {
        this.commit(deleteBackward(this.state))
      }
    } else if (type === 'deleteByCut') this.commit(insertText(this.state, ''))
    else if (type === 'insertFromPaste') {
      const html = event.dataTransfer?.getData('text/html') ?? ''
      const text = event.dataTransfer?.getData('text/plain') ?? event.data ?? ''
      const rich = Boolean(html) && /<(p|h1|h2|h3|h4|li|blockquote|pre|ul|ol)\b/i.test(html)
      const markdown = rich && !(this.sourceMode && text) ? htmlToMarkdown(html) : text
      if (markdown) this.commit(insertText(this.state, markdown))
    } else if (type === 'insertParagraph') this.commit(splitBlock(this.state))
    else if (type === 'insertLineBreak') this.commit(insertSoftBreak(this.state))
    else if (type === 'deleteContentBackward') this.commit(deleteBackward(this.state))
    else if (type === 'deleteContentForward') this.commit(deleteForward(this.state))
    else if (type === 'historyUndo') this.commit(undo(this.state))
    else if (type === 'historyRedo') this.commit(redo(this.state))
  }

  private onPointerDown = (event: PointerEvent) => {
    this.blockChrome.pointerDown(event)
    if (this.linkPopover?.isConnected) {
      const target = event.target
      if (!(target instanceof Node && (this.linkPopover.contains(target) || linkAnchor(target)))) {
        this.hideLinkPopover()
      }
    }
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (this.blockChrome.isMenuOpen() && event.key === 'Escape') {
      event.preventDefault()
      this.blockChrome.hideMenu()
      return
    }
    if (this.isChromeTarget(event.target)) return
    if (this.composing || event.isComposing) return
    if (this.handleSlashKeys(event)) return
    runShortcut(event, this.keymap)
  }

  /** While the slash menu is open, arrows, enter and escape drive it. */
  private handleSlashKeys(event: KeyboardEvent): boolean {
    if (!this.slash?.isOpen()) return false
    if (event.key === 'Escape') {
      event.preventDefault()
      this.hideSlash()
      return true
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      this.slash.move(event.key === 'ArrowDown' ? 1 : -1)
      return true
    }
    if (event.key !== 'Enter') return false
    const command = this.slash.selected()
    if (!command) return false
    event.preventDefault()
    this.executeSlash(command)
    return true
  }

  private onPaste = (event: ClipboardEvent) => {
    if (this.isChromeTarget(event.target)) return
    if (!this.editable) {
      event.preventDefault()
      return
    }
    if (this.composing) return
    event.preventDefault()
    const files = [...(event.clipboardData?.files ?? [])]
    const image = files.find((file) => file.type.startsWith('image/'))
    if (image && this.options.onUploadImage) {
      void this.insertImage(image)
      return
    }
    const html = event.clipboardData?.getData('text/html') ?? ''
    const text = event.clipboardData?.getData('text/plain') ?? ''
    const rich = Boolean(html) && /<(p|h1|h2|h3|h4|li|blockquote|pre|ul|ol)\b/i.test(html)
    // Source mode edits the markdown string itself. Converting the clipboard
    // HTML there would wrap copied markdown in a code fence when the source
    // page put it inside <pre>, so keep the plain text untouched.
    const markdown = rich && !(this.sourceMode && text) ? htmlToMarkdown(html) : text
    if (markdown) this.commit(insertText(this.state, markdown))
  }

  private async insertImage(file: File): Promise<void> {
    const upload = this.options.onUploadImage
    if (!upload) return
    const url = await upload(file)
    if (!url || this.abort.signal.aborted) return
    const alt = file.name.replace(/\.[^.]+$/, '')
    this.insertImageUrl(url, alt)
  }

  private onCopy = (event: ClipboardEvent) => {
    if (this.isChromeTarget(event.target)) return
    if (!this.sourceMode) {
      copySelectionAsRich(this.element, event)
      return
    }
    const slice = this.selectedText()
    if (slice == null) return
    event.preventDefault()
    event.clipboardData?.setData('text/plain', slice)
  }

  private onCut = (event: ClipboardEvent) => {
    if (this.isChromeTarget(event.target)) return
    if (!this.editable) {
      this.onCopy(event)
      return
    }
    if (!this.sourceMode) {
      if (!copySelectionAsRich(this.element, event)) return
      this.commit(insertText(this.state, ''))
      return
    }
    const slice = this.selectedText()
    if (slice == null) return
    event.preventDefault()
    event.clipboardData?.setData('text/plain', slice)
    this.commit(insertText(this.state, ''))
  }

  private selectedText(): string | null {
    const from = Math.min(this.state.selection.anchor, this.state.selection.head)
    const to = Math.max(this.state.selection.anchor, this.state.selection.head)
    if (from === to) return null
    return this.state.doc.slice(from, to)
  }

  private onCompositionStart = (event: CompositionEvent) => {
    if (this.isChromeTarget(event.target)) return
    if (!this.editable) return
    this.composing = true
    this.hideSlash()
    this.compositionSelection = this.state.selection
    this.surface().classList.add('v5-composing')
  }

  private onCompositionEnd = (event: CompositionEvent) => {
    if (this.isChromeTarget(event.target)) return
    if (!this.editable) {
      this.composing = false
      return
    }
    this.composing = false
    this.surface().classList.remove('v5-composing')
    const text = event.data ?? ''
    const selection = this.compositionSelection ?? this.state.selection
    this.compositionSelection = null
    this.ignoreInsert = text
    queueMicrotask(() => {
      if (this.ignoreInsert === text) this.ignoreInsert = null
    })
    if (!text) {
      this.render()
      return
    }
    this.commit(insertText({ ...this.state, selection }, text))
  }

  private onInput = (event: Event) => {
    if (this.isChromeTarget(event.target)) return
    if (this.composing || this.rendering) return
    if (event instanceof InputEvent && event.isComposing) return
    if (this.syncUncontrolledLeafInput()) return
    this.render()
  }

  private syncUncontrolledLeafInput(): boolean {
    if (!this.editable) return false
    const selection = document.getSelection()
    const node = selection?.anchorNode
    if (!node || !this.element.contains(node)) return false
    const element = node instanceof HTMLElement ? node : node.parentElement
    const leaf = element?.closest<HTMLElement>('[data-leaf]')
    if (!leaf || leaf.classList.contains('v5-marker') || leaf.hasAttribute('data-void')) return false
    const start = Number(leaf.getAttribute('data-start') ?? 0)
    const end = Number(leaf.getAttribute('data-end') ?? start)
    if (start < 0 || end < start || end > this.state.doc.length) return false
    let nextText = leaf.textContent ?? ''
    if (leaf.dataset.caret === 'true') nextText = nextText.replace(/\u200b/g, '')
    const prevText = this.state.doc.slice(start, end)
    if (nextText === prevText) return false
    let prefix = 0
    while (prefix < prevText.length && prefix < nextText.length && prevText[prefix] === nextText[prefix]) prefix += 1
    let suffix = 0
    while (
      suffix < prevText.length - prefix &&
      suffix < nextText.length - prefix &&
      prevText[prevText.length - 1 - suffix] === nextText[nextText.length - 1 - suffix]
    ) {
      suffix += 1
    }
    const caretOffset = start + (nextText.length - suffix)
    const nextState = replaceRange(this.state, start, end, nextText)
    this.commit({ ...nextState, selection: { anchor: caretOffset, head: caretOffset } })
    return true
  }

  private onFocus = () => {
    this.focused = true
    if (!this.rendering) this.syncChrome()
  }

  private onBlur = () => {
    if (this.rendering || this.imageResize.active) return
    this.focused = false
    this.hideSlash()
    this.hideLinkPopover()
    this.blockChrome.hideMenu()
    this.clearChrome()
    this.emitSelectionState()
  }

  private syncChrome(): void {
    if (!this.editable) {
      this.clearChrome()
      this.emitSelectionState()
      return
    }
    applyChrome(this.element, this.state.selection.head, this.state.selection.anchor, this.state.doc.length)
    this.syncTableBar()
    this.toolbarHost.sync()
    this.syncMobileContextBar()
    this.updateSlash()
    this.blockChrome.position()
    this.emitSelectionState()
  }

  private clearChrome(): void {
    this.element.querySelectorAll<HTMLElement>('.v5-active, .v5-source-visible').forEach((element) => {
      element.classList.remove('v5-active', 'v5-source-visible')
    })
    this.tableBar?.remove()
    this.hideMobileContextBar()
  }

  private syncTableBar(): void {
    const table = this.element.querySelector('table.v5-table.v5-active')
    if (this.sourceMode || !this.editable || !this.focused || !table || this.resolvedLayout === 'mobile') {
      this.tableBar?.remove()
      return
    }
    const bar = this.ensureTableBar()
    this.element.append(bar)
    const cell = this.element.querySelector<HTMLElement>('th.v5-active, td.v5-active')
    const align = cell?.style.textAlign
    markTableAlign(bar, align === 'center' || align === 'right' ? align : 'left')
    this.positionTableBar()
  }

  private ensureTableBar(): HTMLElement {
    if (this.tableBar) return this.tableBar
    this.tableBar = createTableBar((command: TableCommand) => {
      this.focused = true
      this.commit(editTable(this.state, command))
    }, this.messages)
    return this.tableBar
  }

  private positionTableBar(): void {
    const bar = this.tableBar
    const table = this.element.querySelector('table.v5-table.v5-active')
    if (!bar || !table || !bar.isConnected) return
    positionTableBar(bar, table, this.element)
  }

  private onImagePointerDown = (event: PointerEvent) => {
    this.imageResize.pointerDown(event)
  }

  private onImagePointerMove = (event: PointerEvent) => {
    this.imageResize.pointerMove(event)
  }

  private onImagePointerUp = (event: PointerEvent) => {
    this.imageResize.pointerUp(event)
  }

  private onMouseDown = (event: MouseEvent) => {
    const target = event.target
    if (!(target instanceof Element) || !this.element.contains(target)) return
    if (target.closest('.v5md-find')) return
    const link = linkAnchor(target)
    if (link && this.opensLink(event)) {
      event.preventDefault()
      return
    }
    const lineNumber = target.closest<HTMLElement>('.v5-source-number')
    if (lineNumber) {
      event.preventDefault()
      const offset = Number(lineNumber.closest<HTMLElement>('.v5-source-line')?.dataset.start ?? 0)
      this.state = { ...this.state, selection: { anchor: offset, head: offset } }
      this.focused = true
      this.focusSurface()
      this.syncChrome()
      this.restoreSelection()
      return
    }
    if (
      target.closest(
        '.v5-toolbar, .v5-outline, .v5-tablebar, .v5-contextbar, .v5-slash-menu, .v5-block-handle, .v5-block-menu, .v5-image-resize, .v5-link-popover',
      )
    ) {
      event.preventDefault()
      return
    }
    const check = target.closest<HTMLElement>('.v5-check')
    if (check) {
      event.preventDefault()
      // Toggling a task is the one edit preview mode allows.
      if (this.editable) {
        this.focused = true
        this.focusSurface()
      }
      this.commit(toggleTask(this.state, Number(check.dataset.start ?? 0)), true)
      return
    }
    if (target.closest('video, audio, .v5-video-start, a.v5-video-glyph')) return
    const voidHost = target.closest<HTMLElement>('[data-void]')
    if (voidHost?.dataset.void === 'image') {
      event.preventDefault()
      const host = voidHost.closest<HTMLElement>('[data-start]')
      if (!host) return
      const start = Number(host.getAttribute('data-start') ?? 0)
      const end = Number(host.getAttribute('data-end') ?? start)
      this.state = { ...this.state, selection: imageAltRange(this.state.doc, start, end) }
      this.focused = true
      this.focusSurface()
      this.syncChrome()
      this.restoreSelection()
      return
    }
    if (
      voidHost?.dataset.void === 'math' ||
      voidHost?.dataset.void === 'diagram' ||
      voidHost?.dataset.void === 'widget'
    ) {
      event.preventDefault()
      const host = voidHost.closest<HTMLElement>('[data-start]')
      if (!host) return
      const offset = atomicCaret(host, voidHost.dataset.void)
      this.state = { ...this.state, selection: { anchor: offset, head: offset } }
      this.focused = true
      this.focusSurface()
      this.syncChrome()
      this.restoreSelection()
      return
    }
    if (!voidHost) return
    const host = voidHost.closest<HTMLElement>('[data-start]')
    if (!host) return
    event.preventDefault()
    const start = Number(host.getAttribute('data-start') ?? 0)
    const end = Number(host.getAttribute('data-end') ?? start)
    this.state = { ...this.state, selection: { anchor: start, head: end } }
    this.focused = true
    this.syncChrome()
    this.restoreSelection()
  }

  private opensLink(event: MouseEvent): boolean {
    if (event.button !== 0 || event.altKey || event.shiftKey) return false
    return event.metaKey || event.ctrlKey
  }

  private onClick = (event: MouseEvent) => {
    const link = linkAnchor(event.target)
    if (!link || !this.element.contains(link)) {
      this.hideLinkPopover()
      return
    }
    event.preventDefault()
    const href = link.getAttribute('href') ?? ''
    if (this.resolvedLayout === 'mobile') {
      if (!this.editable) {
        this.hideLinkPopover()
        openExternalLink(href, this.options.onOpenLink)
        return
      }
      this.showLinkPopover(link, href)
      return
    }
    if (!this.opensLink(event)) return
    openExternalLink(href, this.options.onOpenLink)
  }

  private onContextMenu = (event: MouseEvent) => {
    const link = linkAnchor(event.target)
    if (!link || !this.element.contains(link)) return
    event.preventDefault()
    // A Ctrl+click also dispatches click. That click opens the link; opening here as well makes two tabs.
    if (event.ctrlKey || event.metaKey) return
    openExternalLink(link.getAttribute('href') ?? '', this.options.onOpenLink)
  }

  private onSelectionChange = () => {
    if (this.rendering || this.composing || this.imageResize.active) return
    const selection = document.getSelection()
    if (!selection?.anchorNode || !this.element.contains(selection.anchorNode)) return
    if (this.isChromeTarget(selection.anchorNode)) return
    const anchor = domPointToOffset(this.element, selection.anchorNode, selection.anchorOffset)
    const head = domPointToOffset(this.element, selection.focusNode, selection.focusOffset)
    if (anchor == null || head == null) return
    if (anchor !== this.state.selection.anchor || head !== this.state.selection.head) {
      this.state = { ...this.state, selection: { anchor, head } }
      this.blockChrome.reset()
    }
    if (this.focused || document.activeElement === this.surface()) {
      this.focused = true
      this.syncChrome()
    }
  }

  private updateSlash(): void {
    if (
      !this.editable ||
      this.composing ||
      this.sourceMode ||
      this.state.selection.anchor !== this.state.selection.head
    ) {
      this.hideSlash()
      return
    }
    const to = this.state.selection.head
    const from = this.state.doc.lastIndexOf('\n', to - 1) + 1
    const text = this.state.doc.slice(from, to)
    const path = pathAt(parse(this.state.doc), Math.max(from, to - 1), this.state.doc.length)
    if (
      !/^\/[^\n]*$/.test(text) ||
      path.some((node) => ['code', 'yaml', 'math', 'table', 'inlineCode'].includes(node.type))
    ) {
      this.hideSlash()
      return
    }
    const options = matchSlashCommands(text.slice(1), this.pluginRegistry.allSlashItems(), this.messages)
    if (options.length === 0) {
      this.hideSlash()
      return
    }
    this.slashRange = { from, to }
    this.slash ??= createSlashMenu({ onPick: (item) => void this.executeSlash(item) })
    this.slash.show(this.element, options, offsetToDomPoint(this.element, to))
  }

  private async executeSlash(item: SlashMenuItem): Promise<void> {
    const range = this.slashRange
    if (!range) return
    this.hideSlash()
    this.focused = true
    if (item.source === 'builtin') {
      this.commit(applySlashCommand(this.state, range.from, range.to, item.command as SlashCommand))
    } else {
      this.commit(replaceRange(this.state, range.from, range.to, ''))
      await this.runCommand(item.command)
    }
    this.focusSurface()
  }

  private hideSlash(): void {
    this.slash?.hide()
    this.slashRange = null
  }

  private onHoverBlock = (event: MouseEvent) => {
    this.blockChrome.hover(event)
  }

  private runBlockAction(action: string, sourceStart?: number): void {
    this.blockChrome.hideMenu()
    const blocks = this.topBlocks().filter((block) => block.end > block.start && block.type !== 'yaml')
    const source = sourceStart ?? this.blockChrome.currentSource()
    const index = blocks.findIndex((block) => block.start === source)
    if (index < 0) return
    const block = blocks[index]
    if (action === 'up' || action === 'down') {
      const target = blocks[index + (action === 'up' ? -1 : 1)]
      if (target) this.moveBlock(block.start, target.start, action === 'up' ? 'before' : 'after')
      return
    }
    if (action === 'delete') {
      const end = blocks[index + 1]?.start ?? this.state.doc.length
      this.commit(insertText({ ...this.state, selection: { anchor: block.start, head: end } }, ''))
    } else if (action === 'before' || action === 'after') {
      const offset = action === 'before' ? block.start : block.end
      this.commit(insertText({ ...this.state, selection: { anchor: offset, head: offset } }, '\n\n'))
    } else {
      this.commit(convertTopLevelBlock(this.state, block.start, action as BlockType))
    }
    this.blockChrome.hide()
  }

  private topBlocks(): TopBlock[] {
    const doc = this.state.doc
    return parse(doc).children.map((node) => ({
      start: node.start,
      end: node.end,
      type: node.type,
      childCount: node.children.length,
      multiLine: doc.slice(node.start, node.end).includes('\n'),
    }))
  }

  private onDragStart = (event: DragEvent) => {
    this.blockChrome.dragStart(event)
  }

  private onDragOver = (event: DragEvent) => {
    this.blockChrome.dragOver(event)
  }

  private onDrop = (event: DragEvent) => {
    this.blockChrome.drop(event)
  }

  private onDragEnd = () => {
    this.blockChrome.dragEnd()
  }

  private resolveLayout(): 'desktop' | 'mobile' {
    if (this.layoutOption === 'mobile' || this.layoutOption === 'desktop') return this.layoutOption
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(pointer: coarse)').matches) return 'mobile'
    }
    if (this.element.clientWidth > 0 && this.element.clientWidth <= 768) return 'mobile'
    return 'desktop'
  }

  private effectiveToolbarPlacement(): ToolbarPlacement {
    if (!this.toolbarVisible) return 'none'
    if (this.toolbarPlacementOption) return this.toolbarPlacementOption
    return this.resolvedLayout === 'mobile' ? 'keyboard' : 'top'
  }

  private measureCursorRect(): { top: number; bottom: number; left: number; right: number } | null {
    const point = offsetToDomPoint(this.element, this.state.selection.head)
    if (!point || typeof document.createRange !== 'function') return null
    try {
      const range = document.createRange()
      range.setStart(point.node, point.offset)
      range.collapse(true)
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0) return null
      return {
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
      }
    } catch {
      return null
    }
  }

  private ensureCaretVisible(): void {
    const rect = this.measureCursorRect()
    if (!rect || typeof DOMRect === 'undefined') return
    const barHeight = this.effectiveToolbarPlacement() === 'keyboard' ? 52 : 0
    this.viewport.ensureRectVisible(
      new DOMRect(rect.left, rect.top, Math.max(1, rect.right - rect.left), Math.max(16, rect.bottom - rect.top)),
      barHeight + 24,
    )
  }

  private emitSelectionState(): void {
    const callback = this.options.onSelectionStateChange
    if (!callback) return
    const next = this.getSelectionState()
    const serialized = JSON.stringify(next)
    if (serialized === this.lastSelectionStateJson) return
    this.lastSelectionStateJson = serialized
    callback(next)
  }

  private showLinkPopover(link: HTMLAnchorElement, href: string): void {
    this.hideLinkPopover()
    const popover = document.createElement('div')
    popover.className = 'v5-link-popover'
    popover.contentEditable = 'false'

    const openBtn = document.createElement('button')
    openBtn.type = 'button'
    openBtn.dataset.linkAction = 'open'
    openBtn.setAttribute('aria-label', this.messages.link.open)
    openBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M10 14 20 4"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>'
    openBtn.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      this.hideLinkPopover()
      openExternalLink(href, this.options.onOpenLink)
    })

    const editBtn = document.createElement('button')
    editBtn.type = 'button'
    editBtn.dataset.linkAction = 'edit'
    editBtn.setAttribute('aria-label', this.messages.link.edit)
    editBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'
    editBtn.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      this.hideLinkPopover()
      const start = Number(link.getAttribute('data-start') ?? 0)
      const end = Number(link.getAttribute('data-end') ?? start)
      const caret = start < end ? start + 1 : start
      this.state = { ...this.state, selection: { anchor: caret, head: caret } }
      this.focused = true
      this.focusSurface()
      this.syncChrome()
      this.restoreSelection()
    })

    popover.append(openBtn, editBtn)
    this.linkPopover = popover
    this.element.append(popover)
    const linkRect = link.getBoundingClientRect()
    const hostRect = this.element.getBoundingClientRect()
    const top = Math.max(4, linkRect.top - hostRect.top - (popover.offsetHeight || 40) - 6)
    const left = Math.max(4, Math.min(hostRect.width - (popover.offsetWidth || 84) - 4, linkRect.left - hostRect.left))
    popover.style.top = `${top}px`
    popover.style.left = `${left}px`
  }

  private hideLinkPopover(): void {
    this.linkPopover?.remove()
    this.linkPopover = null
  }

  private syncMobileContextBar(): void {
    const modeAActive =
      this.resolvedLayout === 'mobile' &&
      this.effectiveToolbarPlacement() === 'keyboard' &&
      this.editable &&
      !this.sourceMode &&
      this.focused
    if (!modeAActive) {
      this.mobileContextDismissed = false
      this.hideMobileContextBar()
      return
    }

    const state = this.getSelectionState()
    const kind = state.inTable ? 'table' : state.inImage ? 'image' : null
    if (!kind) {
      this.mobileContextDismissed = false
      this.hideMobileContextBar()
      return
    }
    if (this.mobileContextDismissed) {
      this.hideMobileContextBar()
      return
    }

    const bar = document.createElement('div')
    bar.className = 'v5-contextbar'
    bar.dataset.context = kind
    bar.contentEditable = 'false'
    bar.setAttribute('role', 'toolbar')
    bar.setAttribute('aria-label', kind === 'table' ? this.messages.table.aria : this.messages.toolbar.image)
    bar.addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('button')) event.preventDefault()
    })

    const back = document.createElement('button')
    back.type = 'button'
    back.className = 'v5-contextbar-back'
    back.setAttribute('aria-label', this.messages.toolbar.aria)
    back.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>'
    back.addEventListener('click', () => {
      this.mobileContextDismissed = true
      this.syncMobileContextBar()
    })
    bar.append(back)

    if (kind === 'table') {
      const tableBar = createTableBar((command: TableCommand) => {
        this.runTableCommand(command)
      }, this.messages)
      markTableAlign(tableBar, state.tableAlign ?? 'left')
      bar.append(tableBar)
    } else {
      for (const percent of [50, 75, 100] as const) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'v5-contextbar-preset'
        btn.dataset.imagePercent = String(percent)
        btn.setAttribute('aria-label', `${percent}%`)
        btn.textContent = `${percent}%`
        btn.addEventListener('click', () => {
          this.resizeSelectedImagePercent(percent)
        })
        bar.append(btn)
      }
    }

    this.mobileContextBar?.remove()
    this.mobileContextBar = bar
    this.element.append(bar)
    this.toolbarHost.setHidden(true)
  }

  private hideMobileContextBar(): void {
    if (this.mobileContextBar) {
      this.mobileContextBar.remove()
      this.mobileContextBar = null
    }
    this.toolbarHost.setHidden(!this.toolbarVisible || this.effectiveToolbarPlacement() === 'none')
  }
}

function imageAltRange(doc: string, start: number, end: number): { anchor: number; head: number } {
  const match = /^!\[([^\]]*)\]/.exec(doc.slice(start, end))
  if (!match) return { anchor: start, head: end }
  const from = start + 2
  return { anchor: from, head: from + match[1].length }
}

function atomicCaret(host: HTMLElement, kind: string): number {
  if (kind === 'diagram' || kind === 'widget') {
    const code = host.querySelector('code [data-leaf]')
    if (code) return Number(code.getAttribute('data-start') ?? 0)
  }
  const source = host.querySelector('.v5-source')
  const start = Number(source?.getAttribute('data-start') ?? host.dataset.start ?? 0)
  const end = Number(source?.getAttribute('data-end') ?? host.dataset.end ?? start)
  const jump = host.dataset.block === 'math' ? 2 : 1
  if (end <= start) return start
  return Math.min(start + jump, end - 1)
}
