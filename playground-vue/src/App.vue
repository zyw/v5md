<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { Editor } from '@v5md/view'
import { V5Editor } from '@v5md/vue'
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

const locale = ref<PlaygroundLocale>(detectPlaygroundLocale())
const copy = computed(() => playgroundCopy(locale.value))
const markdown = ref(copy.value.sample)
const editor = shallowRef<Editor | null>(null)
const typography = shallowRef<TypographyApi | null>(null)
const exporter = shallowRef<ExportApi | null>(null)
const sourceMode = ref(false)
const preview = ref(false)
const showOutline = ref(true)
const showToolbar = ref(true)
const toolbarSticky = ref(true)
const outlineSticky = ref(true)
const showLineNumbers = ref(true)
const fontSize = ref(15)
const contentPadding = ref<PlaygroundPadding>({ ...DEFAULT_PLAYGROUND_PADDING })
const paddingMenuOpen = ref(false)
const paddingMenuEl = ref<HTMLElement | null>(null)
const paddingPresets = PLAYGROUND_PADDING_PRESETS
const theme = ref<PlaygroundThemeId>('paper')
const themeMenuOpen = ref(false)
const themeMenuEl = ref<HTMLElement | null>(null)
type ExportKind = 'markdown' | 'html' | 'image' | 'pdf'
const exportFeedback = ref<{ kind: ExportKind; phase: 'exporting' | 'done' | 'error' } | null>(null)
let exportTimer: ReturnType<typeof setTimeout> | null = null
const showScrollTop = ref(false)
const themeGroups = PLAYGROUND_THEME_GROUPS

const plugins = computed(() => {
  const lang = locale.value
  return [
    createTypographyPlugin({ defaultSize: 15 }),
    createExportPlugin({ title: copy.value.exportTitle, locale: lang }),
    createMermaidPlugin({ locale: lang }),
    createMindmapPlugin({ locale: lang }),
    createEchartsPlugin({ locale: lang }),
    createVideoPlugin({ locale: lang }),
  ]
})

function clearExportTimer() {
  if (exportTimer === null) return
  clearTimeout(exportTimer)
  exportTimer = null
}

watch(locale, (next) => {
  markdown.value = playgroundCopy(next).sample
  clearExportTimer()
  exportFeedback.value = null
})

function setLocale(next: PlaygroundLocale) {
  if (locale.value === next) return
  locale.value = next
}

function onReady(instance: Editor) {
  editor.value = instance
  typography.value = instance.getPlugin<TypographyApi>('typography')?.api ?? null
  exporter.value = instance.getPlugin<ExportApi>('export')?.api ?? null
  instance.setTheme(theme.value)
  instance.setToolbarSticky(toolbarSticky.value)
  instance.setOutlineSticky(outlineSticky.value)
}

function changeFontSize(next: number) {
  const size = Math.min(28, Math.max(12, next))
  fontSize.value = size
  typography.value?.setFontSize(size)
}

function changeTheme(next: PlaygroundThemeId) {
  theme.value = next
  themeMenuOpen.value = false
  editor.value?.setTheme(next)
}

function updatePaddingSide(side: keyof PlaygroundPadding, raw: string) {
  const parsed = raw === '' ? 0 : Number(raw)
  if (!Number.isFinite(parsed)) return
  const value = Math.min(160, Math.max(0, Math.round(parsed)))
  contentPadding.value = { ...contentPadding.value, [side]: value }
}

function applyPaddingPreset(preset: PlaygroundPadding) {
  contentPadding.value = { ...preset }
}

function isPaddingPresetActive(preset: PlaygroundPadding) {
  const current = contentPadding.value
  return (
    current.top === preset.top &&
    current.right === preset.right &&
    current.bottom === preset.bottom &&
    current.left === preset.left
  )
}

const hasCustomPadding = computed(() => !isPaddingPresetActive(DEFAULT_PLAYGROUND_PADDING))

const paddingFields = computed(() => [
  { side: 'top' as const, label: copy.value.paddingTop },
  { side: 'bottom' as const, label: copy.value.paddingBottom },
  { side: 'left' as const, label: copy.value.paddingLeft },
  { side: 'right' as const, label: copy.value.paddingRight },
])

function onMenuPointerDown(event: MouseEvent) {
  const target = event.target as Node
  if (themeMenuOpen.value && !themeMenuEl.value?.contains(target)) themeMenuOpen.value = false
  if (paddingMenuOpen.value && !paddingMenuEl.value?.contains(target)) paddingMenuOpen.value = false
}

function onMenuKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    themeMenuOpen.value = false
    paddingMenuOpen.value = false
  }
}

async function exportFile(kind: ExportKind) {
  if (!exporter.value) return
  clearExportTimer()
  exportFeedback.value = { kind, phase: 'exporting' }
  try {
    if (kind === 'markdown') exporter.value.downloadMarkdown(copy.value.exportFile('md'))
    else if (kind === 'html') await exporter.value.downloadHtml(copy.value.exportFile('html'))
    else if (kind === 'image') await exporter.value.downloadImage(copy.value.exportFile('png'))
    else await exporter.value.downloadPdf(copy.value.exportFile('pdf'))
    exportFeedback.value = { kind, phase: 'done' }
  } catch {
    exportFeedback.value = { kind, phase: 'error' }
  }
  exportTimer = setTimeout(() => {
    exportTimer = null
    exportFeedback.value = null
  }, 1800)
}

function exportButtonLabel(kind: ExportKind, fallback: string) {
  if (exportFeedback.value?.kind !== kind) return fallback
  if (exportFeedback.value.phase === 'exporting') return copy.value.exporting
  if (exportFeedback.value.phase === 'done') return copy.value.exported
  return copy.value.exportFailed
}

function toggleSource() {
  sourceMode.value = !sourceMode.value
  editor.value?.setSourceMode(sourceMode.value)
  if (sourceMode.value) {
    preview.value = false
    paddingMenuOpen.value = false
  }
}

function togglePreview() {
  preview.value = !preview.value
  if (preview.value && sourceMode.value) {
    sourceMode.value = false
    editor.value?.setSourceMode(false)
  }
}

function toggleOutline() {
  showOutline.value = !showOutline.value
  editor.value?.setOutlineVisible(showOutline.value)
}

function toggleToolbar() {
  showToolbar.value = !showToolbar.value
  editor.value?.setToolbarVisible(showToolbar.value)
}

function toggleToolbarSticky() {
  toolbarSticky.value = !toolbarSticky.value
  editor.value?.setToolbarSticky(toolbarSticky.value)
}

function toggleOutlineSticky() {
  outlineSticky.value = !outlineSticky.value
  editor.value?.setOutlineSticky(outlineSticky.value)
}

function toggleLineNumbers() {
  showLineNumbers.value = !showLineNumbers.value
  editor.value?.setLineNumbersVisible(showLineNumbers.value)
}

function togglePaddingMenu() {
  themeMenuOpen.value = false
  paddingMenuOpen.value = !paddingMenuOpen.value
}

function toggleThemeMenu() {
  paddingMenuOpen.value = false
  themeMenuOpen.value = !themeMenuOpen.value
}

function onUploadImage(file: File) {
  return new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

function onWindowScroll() {
  showScrollTop.value = window.scrollY > SCROLL_TOP_THRESHOLD
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  onWindowScroll()
  window.addEventListener('scroll', onWindowScroll, { passive: true })
  window.addEventListener('mousedown', onMenuPointerDown)
  window.addEventListener('keydown', onMenuKeyDown)
})

onUnmounted(() => {
  clearExportTimer()
  window.removeEventListener('scroll', onWindowScroll)
  window.removeEventListener('mousedown', onMenuPointerDown)
  window.removeEventListener('keydown', onMenuKeyDown)
})
</script>

<template>
  <main class="page">
    <div class="atmosphere" aria-hidden="true" />
    <header class="topbar">
      <div class="masthead">
        <div class="brand">
          <img class="brand-lockup" src="/brand/v5md-horizontal-color.svg" alt="v5md" height="44" />
        </div>
        <div class="masthead-side">
          <div class="lang-switch" role="group" :aria-label="copy.langGroup">
            <button type="button" class="chip chip-lang" :aria-pressed="locale === 'zh-CN'" @click="setLocale('zh-CN')">
              {{ copy.langZh }}
            </button>
            <button type="button" class="chip chip-lang" :aria-pressed="locale === 'en'" @click="setLocale('en')">
              {{ copy.langEn }}
            </button>
          </div>
        </div>
      </div>
      <div class="controls">
        <div class="control-group" role="group" :aria-label="copy.view">
          <button type="button" class="chip" :aria-pressed="showOutline" @click="toggleOutline">
            {{ copy.outline }}
          </button>
          <button type="button" class="chip" :aria-pressed="showToolbar" @click="toggleToolbar">
            {{ copy.toolbar }}
          </button>
          <button type="button" class="chip" :aria-pressed="preview" @click="togglePreview">
            {{ preview ? copy.edit : copy.preview }}
          </button>
          <button type="button" class="chip" :aria-pressed="sourceMode" @click="toggleSource">
            {{ copy.source }}
          </button>
          <button
            type="button"
            class="chip"
            :aria-pressed="showLineNumbers"
            :disabled="!sourceMode"
            @click="toggleLineNumbers"
          >
            {{ copy.lineNumbers }}
          </button>
        </div>
        <div class="control-group" role="group" :aria-label="copy.pin">
          <button
            type="button"
            class="chip"
            :aria-pressed="toolbarSticky"
            :disabled="!showToolbar"
            @click="toggleToolbarSticky"
          >
            {{ copy.pinToolbar }}
          </button>
          <button
            type="button"
            class="chip"
            :aria-pressed="outlineSticky"
            :disabled="!showOutline"
            @click="toggleOutlineSticky"
          >
            {{ copy.pinOutline }}
          </button>
        </div>
        <div class="control-group" role="group" :aria-label="copy.editGroup">
          <button type="button" class="chip" @click="editor?.undo()">{{ copy.undo }}</button>
          <button type="button" class="chip" @click="editor?.redo()">{{ copy.redo }}</button>
          <button type="button" class="chip" @click="editor?.openFind()">{{ copy.find }}</button>
        </div>
        <div class="control-group" role="group" :aria-label="copy.fontGroup">
          <button type="button" class="chip" :disabled="fontSize <= 12" @click="changeFontSize(fontSize - 1)">
            A−
          </button>
          <span class="chip-label">{{ fontSize }}</span>
          <button type="button" class="chip" :disabled="fontSize >= 28" @click="changeFontSize(fontSize + 1)">
            A+
          </button>
        </div>
        <div ref="paddingMenuEl" class="control-group padding-menu" role="group" :aria-label="copy.paddingGroup">
          <button
            type="button"
            class="chip chip-padding"
            aria-haspopup="dialog"
            :aria-expanded="paddingMenuOpen"
            :aria-pressed="hasCustomPadding"
            :disabled="sourceMode"
            @click="togglePaddingMenu"
          >
            <span>{{ copy.paddingGroup }}</span>
          </button>
          <div v-if="paddingMenuOpen" class="padding-popover" role="dialog" :aria-label="copy.paddingGroup">
            <div class="padding-presets" role="group" :aria-label="copy.paddingGroup">
              <button
                v-for="preset in paddingPresets"
                :key="preset.id"
                type="button"
                class="chip padding-preset"
                :aria-pressed="isPaddingPresetActive(preset.value)"
                @click="applyPaddingPreset(preset.value)"
              >
                {{ copy.paddingPreset(preset.id) }}
              </button>
            </div>
            <div class="padding-grid">
              <label v-for="field in paddingFields" :key="field.side" class="padding-field">
                <span class="padding-field-label">{{ field.label }}</span>
                <input
                  type="number"
                  min="0"
                  max="160"
                  step="4"
                  inputmode="numeric"
                  :aria-label="`${copy.paddingGroup} ${field.label}`"
                  :value="contentPadding[field.side]"
                  @input="updatePaddingSide(field.side, ($event.target as HTMLInputElement).value)"
                />
                <span class="padding-unit" aria-hidden="true">px</span>
              </label>
            </div>
          </div>
        </div>
        <div ref="themeMenuEl" class="control-group theme-menu" role="group" :aria-label="copy.themeGroup">
          <button
            type="button"
            class="chip chip-theme"
            :aria-label="copy.themeGroup"
            aria-haspopup="menu"
            :aria-expanded="themeMenuOpen"
            @click="toggleThemeMenu"
          >
            <span class="theme-swatch" :data-scheme="copy.themeScheme(theme)" aria-hidden="true"></span>
            <span>{{ copy.themeLabel(theme) }}</span>
          </button>
          <div v-if="themeMenuOpen" class="theme-popover" role="menu">
            <div
              v-for="group in themeGroups"
              :key="group.scheme"
              class="theme-group"
              role="group"
              :aria-label="group.scheme === 'light' ? copy.themeLight : copy.themeDark"
            >
              <div class="theme-group-label" aria-hidden="true">
                {{ group.scheme === 'light' ? copy.themeLight : copy.themeDark }}
              </div>
              <button
                v-for="item in group.themes"
                :key="item.id"
                type="button"
                role="menuitemradio"
                class="theme-option"
                :class="{ 'is-active': theme === item.id }"
                :aria-checked="theme === item.id"
                @click="changeTheme(item.id)"
              >
                <span class="theme-check" aria-hidden="true">{{ theme === item.id ? '✓' : '' }}</span>
                <span class="theme-swatch" :data-scheme="item.scheme" aria-hidden="true"></span>
                {{ copy.themeLabel(item.id) }}
              </button>
            </div>
          </div>
        </div>
        <div class="control-group control-group-export" role="group" :aria-label="copy.exportGroup">
          <button
            type="button"
            class="chip"
            :data-state="exportFeedback?.kind === 'markdown' ? exportFeedback.phase : undefined"
            :aria-busy="exportFeedback?.kind === 'markdown' && exportFeedback.phase === 'exporting'"
            @click="exportFile('markdown')"
          >
            {{ exportButtonLabel('markdown', 'MD') }}
          </button>
          <button
            type="button"
            class="chip"
            :data-state="exportFeedback?.kind === 'html' ? exportFeedback.phase : undefined"
            :aria-busy="exportFeedback?.kind === 'html' && exportFeedback.phase === 'exporting'"
            @click="exportFile('html')"
          >
            {{ exportButtonLabel('html', 'HTML') }}
          </button>
          <button
            type="button"
            class="chip"
            :data-state="exportFeedback?.kind === 'pdf' ? exportFeedback.phase : undefined"
            :aria-busy="exportFeedback?.kind === 'pdf' && exportFeedback.phase === 'exporting'"
            @click="exportFile('pdf')"
          >
            {{ exportButtonLabel('pdf', 'PDF') }}
          </button>
          <button
            type="button"
            class="chip"
            :data-state="exportFeedback?.kind === 'image' ? exportFeedback.phase : undefined"
            :aria-busy="exportFeedback?.kind === 'image' && exportFeedback.phase === 'exporting'"
            @click="exportFile('image')"
          >
            {{ exportButtonLabel('image', copy.image) }}
          </button>
        </div>
      </div>
    </header>
    <section class="workspace">
      <V5Editor
        :key="locale"
        v-model="markdown"
        :locale="locale"
        :theme="theme"
        :content-padding="contentPadding"
        :placeholder="copy.placeholder"
        :editable="!preview"
        :plugins="plugins"
        :on-upload-image="onUploadImage"
        :on-ready="onReady"
      />
    </section>
    <button
      type="button"
      class="scroll-top"
      :class="{ 'is-visible': showScrollTop }"
      :aria-label="copy.backToTop"
      :tabindex="showScrollTop ? 0 : -1"
      @click="scrollToTop"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path fill="currentColor" d="M12 5.5 5.8 11.7l1.4 1.4L11 9.3V19h2V9.3l3.8 3.8 1.4-1.4z" />
      </svg>
    </button>
  </main>
</template>

<style>
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&display=swap');

:root {
  --ink: #0b1220;
  --muted: #5b6b64;
  --line: #d7e0db;
  --panel: rgba(255, 255, 255, 0.78);
  --panel-solid: #fbfdfb;
  --accent: #0f766e;
  --accent-soft: #d8eee9;
  --mist: #f0fdfa;
  --shadow: 0 18px 50px rgb(20 32 28 / 8%);
  color: var(--ink);
  background: #eef3f0;
  font-family: 'Plus Jakarta Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif;
}

* {
  box-sizing: border-box;
}

html {
  overflow-x: clip;
}

body {
  margin: 0;
  min-height: 100vh;
  overflow-x: clip;
}

.page {
  position: relative;
  isolation: isolate;
  max-width: 1240px;
  margin: 0 auto;
  padding: 28px 20px 48px;
}

.atmosphere {
  position: fixed;
  inset: 0;
  z-index: -1;
  background:
    radial-gradient(900px 480px at 8% -10%, #cfe8e0 0%, transparent 55%),
    radial-gradient(700px 420px at 100% 0%, #99f6e4 0%, transparent 48%),
    linear-gradient(180deg, #f0fdfa 0%, #e8efeb 100%);
}

.topbar {
  position: relative;
  z-index: 20;
  display: grid;
  gap: 14px;
  margin-bottom: 18px;
  padding: 18px 18px 16px;
  border: 1px solid rgb(15 118 110 / 12%);
  border-radius: 20px;
  background: linear-gradient(
    135deg,
    rgb(240 253 250 / 92%) 0%,
    rgb(255 255 255 / 88%) 48%,
    rgb(255 255 255 / 78%) 100%
  );
  backdrop-filter: blur(16px);
  box-shadow:
    0 1px 0 rgb(255 255 255 / 90%) inset,
    var(--shadow);
}

.masthead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px 24px;
  flex-wrap: wrap;
}

.brand {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.brand-lockup {
  display: block;
  height: 44px;
  width: auto;
  max-width: min(280px, 72vw);
}

.masthead-side {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.lang-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border: 1px solid rgb(20 32 28 / 8%);
  border-radius: 999px;
  background: linear-gradient(180deg, rgb(255 255 255 / 92%), rgb(255 255 255 / 72%));
}

.controls {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 2px;
  border-top: 1px solid rgb(15 118 110 / 10%);
  /* Keep visible so the theme popover is not clipped. */
  overflow: visible;
}

.control-group {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 2px;
  padding: 4px;
  border: 1px solid rgb(20 32 28 / 8%);
  border-radius: 14px;
  background: linear-gradient(180deg, rgb(255 255 255 / 92%), rgb(255 255 255 / 72%));
  backdrop-filter: blur(14px);
  box-shadow:
    0 1px 0 rgb(255 255 255 / 90%) inset,
    0 8px 20px rgb(20 32 28 / 5%);
}

.chip {
  appearance: none;
  position: relative;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  padding: 7px 10px;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
  white-space: nowrap;
  transition:
    background 160ms ease,
    color 160ms ease,
    border-color 160ms ease,
    box-shadow 160ms ease,
    transform 160ms ease;
}

.chip:hover:not(:disabled) {
  color: var(--ink);
  background: rgb(15 118 110 / 7%);
}

.chip:active:not(:disabled) {
  transform: translateY(1px);
}

.chip[aria-pressed='true'] {
  color: #fff;
  background: linear-gradient(180deg, #178378, #0f766e);
  border-color: rgb(11 84 78 / 35%);
  box-shadow:
    0 1px 0 rgb(255 255 255 / 22%) inset,
    0 6px 14px rgb(15 118 110 / 28%);
}

.chip[aria-pressed='true']:hover:not(:disabled) {
  color: #fff;
  background: linear-gradient(180deg, #1a9184, #11857c);
}

.chip:disabled,
.chip[aria-pressed='true']:disabled {
  cursor: not-allowed;
  color: rgb(91 107 100 / 45%);
  background: rgb(20 32 28 / 4%);
  border-color: transparent;
  box-shadow: none;
  opacity: 1;
}

.chip:focus-visible {
  outline: 2px solid rgb(15 118 110 / 45%);
  outline-offset: 2px;
}

.chip-lang {
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 11px;
}

.chip-theme {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.chip-label {
  min-width: 2.4ch;
  margin: 0 2px;
  padding: 5px 8px;
  border-radius: 7px;
  background: rgb(15 118 110 / 8%);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.theme-menu,
.padding-menu {
  position: relative;
  z-index: 1;
}

.padding-popover {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 2;
  display: grid;
  gap: 10px;
  width: 224px;
  padding: 10px;
  border: 1px solid rgb(20 32 28 / 10%);
  border-radius: 12px;
  background: #fff;
  box-shadow:
    0 1px 0 rgb(255 255 255 / 90%) inset,
    0 14px 36px rgb(20 32 28 / 14%);
}

.padding-presets {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}

.padding-preset {
  padding: 5px 4px;
  font-size: 12px;
  text-align: center;
}

.padding-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.padding-field {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border: 1px solid rgb(20 32 28 / 10%);
  border-radius: 8px;
  background: #f8faf9;
}

.padding-field:focus-within {
  border-color: rgb(15 118 110 / 45%);
  background: #fff;
}

.padding-field-label {
  flex: none;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.padding-field input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
  outline: none;
}

.padding-unit {
  flex: none;
  color: var(--muted);
  font-size: 11px;
}

.theme-popover {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 2;
  display: grid;
  min-width: 196px;
  max-height: min(70vh, 420px);
  overflow-y: auto;
  padding: 6px;
  border: 1px solid rgb(20 32 28 / 10%);
  border-radius: 12px;
  background: #fff;
  box-shadow:
    0 1px 0 rgb(255 255 255 / 90%) inset,
    0 14px 36px rgb(20 32 28 / 14%);
}

.theme-option {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  text-align: left;
  cursor: pointer;
}

.theme-option:hover,
.theme-option.is-active {
  background: rgb(15 118 110 / 8%);
}

.theme-option:focus-visible {
  outline: 2px solid rgb(15 118 110 / 45%);
  outline-offset: -2px;
}

.theme-group + .theme-group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid rgb(20 32 28 / 8%);
}

.theme-group-label {
  padding: 6px 10px 4px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.theme-swatch {
  flex: none;
  width: 12px;
  height: 12px;
  border: 1px solid rgb(20 32 28 / 14%);
  border-radius: 50%;
}

.theme-swatch[data-scheme='light'] {
  background: #fff;
}

.theme-swatch[data-scheme='dark'] {
  border-color: transparent;
  background: #2f3336;
}

.theme-check {
  display: inline-grid;
  place-items: center;
  width: 1em;
  color: var(--accent);
  font-size: 13px;
  line-height: 1;
}

.control-group-export .chip {
  color: var(--ink);
}

.control-group-export .chip:hover:not(:disabled) {
  background: rgb(194 65 12 / 8%);
  color: #9a3412;
}

.control-group-export .chip[data-state='done'] {
  background: rgb(15 118 110 / 12%);
  color: var(--accent);
}

.control-group-export .chip[data-state='error'] {
  background: rgb(185 28 28 / 12%);
  color: #b91c1c;
}

.workspace {
  position: relative;
  z-index: 0;
  min-width: 0;
}

.v5md-host {
  width: 100%;
  min-width: 0;
  min-height: 70vh;
  /* clip rounds the square toolbar corners without creating a scrollport,
     so toolbar/outline sticky can still pin to the page scroll. */
  overflow: clip;
  border: 1px solid var(--line);
  border-radius: 18px;
  /* Follow the active theme so dark themes do not paint pale text on a light host panel. */
  background: var(--v5-bg, var(--panel-solid));
  box-shadow: var(--shadow);
}

.scroll-top {
  appearance: none;
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0;
  padding: 0;
  border: 1px solid rgb(11 84 78 / 28%);
  border-radius: 14px;
  background: linear-gradient(180deg, #178378, #0f766e);
  color: #fff;
  cursor: pointer;
  box-shadow:
    0 1px 0 rgb(255 255 255 / 22%) inset,
    0 12px 28px rgb(15 118 110 / 28%);
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition:
    opacity 180ms ease,
    transform 180ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.scroll-top.is-visible {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0);
}

.scroll-top:hover {
  background: linear-gradient(180deg, #1a9184, #11857c);
}

.scroll-top:focus-visible {
  outline: 2px solid rgb(15 118 110 / 45%);
  outline-offset: 3px;
}

@media (max-width: 720px) {
  .page {
    padding: 20px 14px 36px;
  }

  .topbar {
    padding: 14px;
    border-radius: 16px;
  }

  .masthead {
    align-items: flex-start;
  }

  .masthead-side {
    justify-content: flex-start;
    width: 100%;
  }

  .brand-lockup {
    height: 38px;
  }

  .controls {
    flex-wrap: wrap;
    justify-content: flex-start;
  }

  .control-group {
    flex-wrap: nowrap;
  }
}
</style>
