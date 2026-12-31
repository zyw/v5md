import { sample as sampleZh } from './demo.ts'
import { sample as sampleEn } from './demo.en.ts'

export type PlaygroundLocale = 'zh-CN' | 'en'

export type PlaygroundThemeId =
  | 'paper'
  | 'github'
  | 'nord'
  | 'tokyo-night'
  | 'catppuccin'
  | 'one-dark'
  | 'dracula'
  | 'solarized-light'
  | 'solarized-dark'
  | 'catppuccin-latte'
  | 'rose-pine-dawn'

export interface PlaygroundTheme {
  id: PlaygroundThemeId
  labelZh: string
  labelEn: string
  /** Groups the theme menu; mirrors the `color-scheme` of the matching theme CSS. */
  scheme: 'light' | 'dark'
}

export interface PlaygroundPadding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface PlaygroundPaddingPreset {
  id: 'none' | 'compact' | 'default' | 'spacious'
  value: PlaygroundPadding
}

export const DEFAULT_PLAYGROUND_PADDING: PlaygroundPadding = {
  top: 22,
  right: 36,
  bottom: 28,
  left: 36,
}

export const PLAYGROUND_PADDING_PRESETS: PlaygroundPaddingPreset[] = [
  { id: 'none', value: { top: 0, right: 0, bottom: 0, left: 0 } },
  { id: 'compact', value: { top: 12, right: 16, bottom: 16, left: 16 } },
  { id: 'default', value: DEFAULT_PLAYGROUND_PADDING },
  { id: 'spacious', value: { top: 36, right: 56, bottom: 44, left: 56 } },
]

export interface PlaygroundThemeGroup {
  scheme: PlaygroundTheme['scheme']
  themes: PlaygroundTheme[]
}

export const PLAYGROUND_THEMES: PlaygroundTheme[] = [
  { id: 'paper', labelZh: 'Paper', labelEn: 'Paper', scheme: 'light' },
  { id: 'github', labelZh: 'GitHub', labelEn: 'GitHub', scheme: 'light' },
  { id: 'solarized-light', labelZh: 'Solarized Light', labelEn: 'Solarized Light', scheme: 'light' },
  { id: 'catppuccin-latte', labelZh: 'Catppuccin Latte', labelEn: 'Catppuccin Latte', scheme: 'light' },
  { id: 'rose-pine-dawn', labelZh: 'Rosé Pine Dawn', labelEn: 'Rosé Pine Dawn', scheme: 'light' },
  { id: 'nord', labelZh: 'Nord', labelEn: 'Nord', scheme: 'dark' },
  { id: 'tokyo-night', labelZh: 'Tokyo Night', labelEn: 'Tokyo Night', scheme: 'dark' },
  { id: 'catppuccin', labelZh: 'Catppuccin', labelEn: 'Catppuccin', scheme: 'dark' },
  { id: 'one-dark', labelZh: 'One Dark', labelEn: 'One Dark', scheme: 'dark' },
  { id: 'dracula', labelZh: 'Dracula', labelEn: 'Dracula', scheme: 'dark' },
  { id: 'solarized-dark', labelZh: 'Solarized Dark', labelEn: 'Solarized Dark', scheme: 'dark' },
]

export const PLAYGROUND_THEME_GROUPS: PlaygroundThemeGroup[] = [
  { scheme: 'light', themes: PLAYGROUND_THEMES.filter((theme) => theme.scheme === 'light') },
  { scheme: 'dark', themes: PLAYGROUND_THEMES.filter((theme) => theme.scheme === 'dark') },
]

export interface PlaygroundCopy {
  themeLabel: (id: PlaygroundThemeId) => string
  themeScheme: (id: PlaygroundThemeId) => 'light' | 'dark'
  view: string
  outline: string
  toolbar: string
  preview: string
  edit: string
  source: string
  lineNumbers: string
  pin: string
  pinToolbar: string
  pinOutline: string
  editGroup: string
  undo: string
  redo: string
  find: string
  fontGroup: string
  paddingGroup: string
  paddingTop: string
  paddingRight: string
  paddingBottom: string
  paddingLeft: string
  paddingPreset: (id: PlaygroundPaddingPreset['id']) => string
  themeGroup: string
  themeLight: string
  themeDark: string
  exportGroup: string
  image: string
  exporting: string
  exported: string
  exportFailed: string
  exportTitle: string
  exportFile: (ext: string) => string
  placeholder: string
  langGroup: string
  langZh: string
  langEn: string
  backToTop: string
  sample: string
}

const zh: PlaygroundCopy = {
  themeLabel: (id) => PLAYGROUND_THEMES.find((theme) => theme.id === id)?.labelZh ?? id,
  themeScheme: (id) => PLAYGROUND_THEMES.find((theme) => theme.id === id)?.scheme ?? 'light',
  view: '视图',
  outline: '大纲',
  toolbar: '工具条',
  preview: '预览',
  edit: '编辑',
  source: '源码',
  lineNumbers: '行号',
  pin: '钉顶',
  pinToolbar: '钉工具条',
  pinOutline: '钉大纲',
  editGroup: '编辑',
  undo: '撤销',
  redo: '重做',
  find: '查找',
  fontGroup: '字号',
  paddingGroup: '边距',
  paddingTop: '上',
  paddingRight: '右',
  paddingBottom: '下',
  paddingLeft: '左',
  paddingPreset: (id) => ({ none: '无', compact: '紧凑', default: '默认', spacious: '宽松' })[id],
  themeGroup: '主题',
  themeLight: '浅色',
  themeDark: '深色',
  exportGroup: '导出',
  image: '图片',
  exporting: '导出中…',
  exported: '已导出',
  exportFailed: '导出失败',
  exportTitle: 'v5md 示例',
  exportFile: (ext) => `v5md-示例.${ext}`,
  placeholder: '开始编写…',
  langGroup: '语言',
  langZh: '中文',
  langEn: 'EN',
  backToTop: '回到顶部',
  sample: sampleZh,
}

const en: PlaygroundCopy = {
  themeLabel: (id) => PLAYGROUND_THEMES.find((theme) => theme.id === id)?.labelEn ?? id,
  themeScheme: (id) => PLAYGROUND_THEMES.find((theme) => theme.id === id)?.scheme ?? 'light',
  view: 'View',
  outline: 'Outline',
  toolbar: 'Toolbar',
  preview: 'Preview',
  edit: 'Edit',
  source: 'Source',
  lineNumbers: 'Lines',
  pin: 'Pin',
  pinToolbar: 'Pin bar',
  pinOutline: 'Pin nav',
  editGroup: 'Edit',
  undo: 'Undo',
  redo: 'Redo',
  find: 'Find',
  fontGroup: 'Font size',
  paddingGroup: 'Padding',
  paddingTop: 'Top',
  paddingRight: 'Right',
  paddingBottom: 'Bottom',
  paddingLeft: 'Left',
  paddingPreset: (id) => ({ none: 'None', compact: 'Compact', default: 'Default', spacious: 'Spacious' })[id],
  themeGroup: 'Theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  exportGroup: 'Export',
  image: 'Image',
  exporting: 'Exporting…',
  exported: 'Exported',
  exportFailed: 'Export failed',
  exportTitle: 'v5md sample',
  exportFile: (ext) => `v5md-sample.${ext}`,
  placeholder: 'Start writing…',
  langGroup: 'Language',
  langZh: '中文',
  langEn: 'EN',
  backToTop: 'Back to top',
  sample: sampleEn,
}

export function playgroundCopy(locale: PlaygroundLocale): PlaygroundCopy {
  return locale === 'en' ? en : zh
}

export function detectPlaygroundLocale(): PlaygroundLocale {
  if (typeof navigator === 'undefined') return 'zh-CN'
  const lang = navigator.language?.toLowerCase() ?? ''
  return lang.startsWith('en') ? 'en' : 'zh-CN'
}
