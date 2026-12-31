import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const THEME_DIR = path.resolve(process.cwd(), 'packages/view/src/theme')

const IMPORT = /@import\s+['"]\.\/([^'"]+)['"];?/g

const readTheme = (file = 'index.css'): string =>
  readFileSync(path.join(THEME_DIR, file), 'utf8').replace(IMPORT, (_, name: string) => readTheme(name))

const CSS = readTheme()

/** Splits a selector list while keeping commas inside :is()/:not() intact. */
function splitSelectors(head: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of head) {
    if (char === '(') depth += 1
    if (char === ')') depth -= 1
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts.map((part) => part.trim()).filter(Boolean)
}

function selectors(css: string): string[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...clean.matchAll(/(?:^|\})([^{}]+)\{/g)].flatMap((match) => splitSelectors(match[1] ?? ''))
}

describe('theme isolation', () => {
  it('scopes every selector to the editor root', () => {
    const heads = selectors(CSS)
    expect(heads.length).toBeGreaterThan(100)
    const unscoped = heads.filter((head) => !head.startsWith('.v5md') && !head.startsWith('::highlight('))
    expect(unscoped).toEqual([])
  })

  it('ships token defaults and alternate theme packs', () => {
    expect(CSS).toContain('--v5-bg:')
    expect(CSS).toContain('--v5-font-body:')
    expect(CSS).toContain('--v5-heading-fg:')
    expect(CSS).toContain('--v5-quote-border:')
    for (const theme of [
      'github',
      'nord',
      'tokyo-night',
      'catppuccin',
      'one-dark',
      'dracula',
      'solarized-light',
      'solarized-dark',
      'catppuccin-latte',
      'rose-pine-dawn',
    ]) {
      expect(CSS).toContain(`.v5md[data-theme='${theme}']`)
    }
  })

  it('does not rely on generic class names that a host page could define', () => {
    expect(CSS).not.toMatch(/\.(?:is-(?:active|source|source-mode|preview|composing|selected)|md-marker)(?![\w-])/)
  })

  it('centres task checkboxes so the checked mark cannot move the line', () => {
    // WebKit derives a button's baseline from its content, so baseline alignment
    // pushed the box and the whole line down as soon as the ::after mark appeared.
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = /\.v5md \.v5-doc \.v5-check\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(rule).toContain('vertical-align: middle')
  })

  it('pulls task checkboxes into the marker gutter so tasks align with other lists', () => {
    // Without the marker slot the task content box starts one marker gap further
    // right than a bullet or ordered item and the tasks look indented deeper.
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = /\.v5md \.v5-doc \.v5-check\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(rule).toMatch(/margin:[^;]*-1\.25em/)
    expect(clean).toMatch(/\.v5md \.v5-doc li\.v5-task::marker\s*\{[^}]*visibility: hidden/)
  })

  it('keeps the editor shell square for embedding', () => {
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const shell = /\.v5md \.v5-toolbar\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(shell).toContain('border-radius: 0')
  })

  it('uses block root and .v5-body flex row so sticky toolbars survive WebKit flex-wrap', () => {
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = [...clean.matchAll(/(?<=^|\})([^{}]+)\{([^}]*)\}/g)].map((match) => ({
      selector: (match[1] ?? '').trim(),
      body: match[2] ?? '',
    }))
    const rootRules = rules.filter((rule) => rule.selector === '.v5md').map((rule) => rule.body)
    const bodyRule = rules.find((rule) => rule.selector === '.v5md .v5-body')?.body ?? ''
    const toolbarRules = rules.filter((rule) => rule.selector === '.v5md .v5-toolbar').map((rule) => rule.body)
    const findRule = rules.find((rule) => rule.selector === '.v5md .v5md-find')?.body ?? ''

    expect(rootRules.some((rule) => rule.includes('display: block'))).toBe(true)
    for (const rule of rootRules) {
      expect(rule).not.toMatch(/\bflex-flow\b|\bflex-wrap\b/)
    }

    expect(bodyRule).toContain('display: flex')
    expect(bodyRule).toContain('flex-direction: row')
    expect(bodyRule).toContain('align-items: flex-start')

    expect(toolbarRules).toHaveLength(1)
    expect(toolbarRules[0]).not.toMatch(/flex:\s*1\s+0\s+100%/)
    expect(toolbarRules[0]).not.toContain('align-self: stretch')

    expect(findRule).not.toMatch(/flex:\s*1\s+0\s+100%/)
  })

  it('renders source mode flush without outer padding, border, or radius', () => {
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const docRule = /\.v5md\.v5-source-mode \.v5-doc\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    const sourceRule = /\.v5md \.v5-doc \.v5-source-doc\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(docRule).toContain('padding: 0')
    expect(sourceRule).toContain('border: 0')
    expect(sourceRule).toContain('border-radius: 0')
  })

  it('exposes CSS custom properties for WYSIWYG document padding on all four sides', () => {
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const docRule = /\.v5md \.v5-doc\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(docRule).toContain('--v5-doc-padding-top')
    expect(docRule).toContain('--v5-doc-padding-right')
    expect(docRule).toContain('--v5-doc-padding-bottom')
    expect(docRule).toContain('--v5-doc-padding-left')
  })

  it('keeps source line numbers single-line and border-box sized under host resets', () => {
    // Host pages commonly apply `* { box-sizing: border-box }`; subtracting padding-right
    // from width as well shrinks the content box below N digits and wraps 3+ digit numbers.
    const clean = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = /\.v5md \.v5-doc \.v5-source-number\s*\{([^}]*)\}/.exec(clean)?.[1] ?? ''
    expect(rule).toContain('box-sizing: border-box')
    expect(rule).toContain('width: var(--v5-source-gutter)')
    expect(rule).toContain('white-space: nowrap')
  })

  it('keeps content rules under the document element', () => {
    const heads = selectors(CSS)
    const panels = ['.v5-outline', '.v5-toolbar', '.v5md-find', '.v5-tablebar', '.v5-slash-menu', '.v5-block-menu']
    for (const element of ['h1', 'p', 'a', 'pre', 'code', 'blockquote', 'li', 'th', 'td', 'del', 'mark', 'hr', 'u']) {
      const rules = heads.filter((head) => head.split(/[\s>+~]/).includes(element))
      expect(rules.length).toBeGreaterThan(0)
      for (const rule of rules) {
        const scoped = rule.includes('.v5md .v5-doc') || panels.some((panel) => rule.includes(panel))
        expect(scoped, `${rule} is not scoped to the document or a chrome panel`).toBe(true)
      }
    }
  })
})
