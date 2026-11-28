import {
  createFencedWidgetShell,
  resolveLocale,
  type BlockDestroyContext,
  type BlockHydrateContext,
  type BlockRenderContext,
  type BlockUpdateContext,
  type LocaleCode,
  type V5mdBlockRenderer,
  type V5mdPlugin,
} from '@v5md/view'

export interface EchartsLike {
  init(el: HTMLElement): EchartsInstance
}

export interface EchartsInstance {
  setOption(option: object, notMerge?: boolean): void
  resize(): void
  dispose(): void
}

export interface EchartsPluginOptions {
  /** Plugin name; defaults to `'echarts'`. */
  name?: string
  /** Matched fenced lang(s); defaults to `'echarts'`. */
  lang?: string | string[]
  /** Preview height; defaults to `280`. */
  height?: number | string
  /** Whether to show the chart insert button in the toolbar; defaults to `true`. */
  toolbar?: boolean
  /** Default option used when inserting a template; defaults to a bar chart. */
  template?: object
  /** Override dynamic import for testing. */
  loadEcharts?: () => Promise<EchartsLike>
  /** UI language for toolbar / slash / status text. Defaults to zh-CN. */
  locale?: LocaleCode | string
}

export interface EchartsApi {
  /** Inserts an `echarts` fenced code block at the caret. */
  insertTemplate(option?: object): boolean
}

type EchartsCopy = {
  title: string
  drawing: string
  empty: string
  notObject: string
  invalidJson: string
  template: object
}

const COPY: Record<LocaleCode, EchartsCopy> = {
  'zh-CN': {
    title: '图表',
    drawing: '正在绘制图表…',
    empty: '请填写 JSON 格式的 ECharts option',
    notObject: 'ECharts option 必须是 JSON 对象',
    invalidJson: 'JSON 无法解析',
    template: {
      title: { text: '季度营收', left: 'center' },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 48, right: 24, top: 48, bottom: 48 },
      xAxis: { type: 'category', data: ['Q1', 'Q2', 'Q3', 'Q4'] },
      yAxis: { type: 'value', name: '万元' },
      series: [
        { name: '产品 A', type: 'bar', data: [120, 200, 150, 80], itemStyle: { borderRadius: [4, 4, 0, 0] } },
        { name: '产品 B', type: 'bar', data: [60, 90, 130, 170], itemStyle: { borderRadius: [4, 4, 0, 0] } },
      ],
      color: ['#3b82f6', '#10b981'],
    },
  },
  en: {
    title: 'Chart',
    drawing: 'Drawing chart…',
    empty: 'Provide a JSON ECharts option',
    notObject: 'ECharts option must be a JSON object',
    invalidJson: 'Invalid JSON',
    template: {
      title: { text: 'Quarterly revenue', left: 'center' },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 48, right: 24, top: 48, bottom: 48 },
      xAxis: { type: 'category', data: ['Q1', 'Q2', 'Q3', 'Q4'] },
      yAxis: { type: 'value', name: 'USD k' },
      series: [
        { name: 'Product A', type: 'bar', data: [120, 200, 150, 80], itemStyle: { borderRadius: [4, 4, 0, 0] } },
        { name: 'Product B', type: 'bar', data: [60, 90, 130, 170], itemStyle: { borderRadius: [4, 4, 0, 0] } },
      ],
      color: ['#3b82f6', '#10b981'],
    },
  },
}

const CHART_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4.5 19.2V5.2M4.5 19.2h15"/><path d="M8.2 16.2v-4.6M12 16.2V8.4M15.8 16.2v-2.8"/></svg>'

const charts = new WeakMap<HTMLElement, EchartsInstance>()

function heightCss(height: number | string): string {
  return typeof height === 'number' ? `${height}px` : height
}

function parseOption(source: string, copy: EchartsCopy): { option: object } | { error: string } {
  const text = source.trim()
  if (!text) return { error: copy.empty }
  try {
    const option = JSON.parse(text) as unknown
    if (!option || typeof option !== 'object' || Array.isArray(option)) {
      return { error: copy.notObject }
    }
    return { option }
  } catch {
    return { error: copy.invalidJson }
  }
}

function previewOf(element: HTMLElement): HTMLElement | null {
  return (
    element.querySelector<HTMLElement>('[data-void="widget"]') ??
    element.querySelector<HTMLElement>('.v5-echarts-preview')
  )
}

function fenceBlock(lang: string, option: object): string {
  return `\n\`\`\`${lang}\n${JSON.stringify(option, null, 2)}\n\`\`\`\n`
}

async function defaultLoadEcharts(): Promise<EchartsLike> {
  const mod = await import('echarts')
  return mod as EchartsLike
}

function createRenderer(
  options: Required<Pick<EchartsPluginOptions, 'lang' | 'height'>> &
    Pick<EchartsPluginOptions, 'loadEcharts'> & { copy: EchartsCopy },
): V5mdBlockRenderer {
  const langs = Array.isArray(options.lang) ? options.lang : [options.lang]
  const primaryLang = langs[0] ?? 'echarts'
  const load = options.loadEcharts ?? defaultLoadEcharts
  const { copy } = options

  const paint = async (ctx: BlockHydrateContext | BlockUpdateContext, preview: HTMLElement) => {
    preview.style.height = heightCss(options.height)
    preview.style.minHeight = heightCss(options.height)
    preview.style.overflow = 'hidden'
    const parsed = parseOption(ctx.source, copy)
    if ('error' in parsed) {
      const existing = charts.get(preview)
      if (existing) {
        existing.dispose()
        charts.delete(preview)
      }
      preview.replaceChildren()
      preview.textContent = parsed.error
      return
    }
    const echarts = await load()
    if (!ctx.isCurrent() || ctx.signal.aborted) return
    let chart = charts.get(preview)
    if (!chart) {
      preview.replaceChildren()
      chart = echarts.init(preview)
      charts.set(preview, chart)
    }
    chart.setOption(parsed.option, true)
    // Layout may not be final on first paint; resize once more on the next frame.
    chart.resize()
    requestAnimationFrame(() => {
      if (!ctx.isCurrent() || ctx.signal.aborted) return
      chart?.resize()
    })
  }

  return {
    id: 'echarts',
    lang: langs.length === 1 ? primaryLang : langs,
    render(ctx: BlockRenderContext) {
      const { root, preview } = createFencedWidgetShell(ctx.node, {
        blockClass: 'v5-echarts',
        previewClass: 'v5-echarts-preview',
        placeholder: copy.drawing,
      })
      preview.style.height = heightCss(options.height)
      preview.style.minHeight = heightCss(options.height)
      preview.dataset.echartsSource = ctx.source
      return root
    },
    async hydrate(ctx) {
      const preview = previewOf(ctx.element)
      if (!preview) return
      await paint(ctx, preview)
    },
    async update(ctx) {
      const preview = ctx.previous
      preview.dataset.echartsSource = ctx.source
      await paint(ctx, preview)
    },
    destroy(ctx: BlockDestroyContext) {
      const preview = previewOf(ctx.element)
      if (!preview) return
      const chart = charts.get(preview)
      if (!chart) return
      chart.dispose()
      charts.delete(preview)
    },
  }
}

export function createEchartsPlugin(options: EchartsPluginOptions = {}): V5mdPlugin<EchartsApi> {
  const name = options.name ?? 'echarts'
  const lang = options.lang ?? 'echarts'
  const primaryLang = (Array.isArray(lang) ? lang[0] : lang)?.trim().toLowerCase() || 'echarts'
  const height = options.height ?? 280
  const copy = COPY[resolveLocale(options.locale)]
  const template = options.template ?? copy.template
  const showToolbar = options.toolbar !== false
  const renderer = createRenderer({ lang, height, loadEcharts: options.loadEcharts, copy })

  return {
    name,
    blocks: [renderer],
    commands: {
      'echarts.insert': {
        isEnabled: (state) => state.editable && !state.sourceMode,
        run: ({ insertText }, option?: unknown) => {
          const body = option && typeof option === 'object' ? option : template
          return insertText(fenceBlock(primaryLang, body as object))
        },
      },
    },
    slash: [
      {
        id: 'echarts.insert',
        command: 'echarts.insert',
        title: copy.title,
        keywords: ['echarts', 'chart', '图'],
        order: 80,
      },
    ],
    toolbar: showToolbar
      ? [
          {
            id: 'echarts.insert',
            command: 'echarts.insert',
            label: copy.title,
            icon: CHART_ICON,
            group: 'insert',
            order: 60,
          },
        ]
      : undefined,
    api: (context) => ({
      insertTemplate(option) {
        return context.insertText(fenceBlock(primaryLang, option ?? template))
      },
    }),
  }
}
