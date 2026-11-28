export interface ViewportMetrics {
  height: number
  offsetTop: number
  keyboardHeight: number
  keyboardOpen: boolean
}

export interface ViewportManagerOptions {
  host: HTMLElement
  onChange?: (metrics: ViewportMetrics) => void
}

const KEYBOARD_THRESHOLD_PX = 100

/** Tracks `visualViewport` geometry to expose soft-keyboard metrics and keep the caret visible. */
export class ViewportManager {
  private readonly host: HTMLElement
  private readonly onChange?: (metrics: ViewportMetrics) => void
  private readonly abort = new AbortController()
  private metrics: ViewportMetrics

  constructor(options: ViewportManagerOptions) {
    this.host = options.host
    this.onChange = options.onChange
    this.metrics = this.measure()
    this.applyCssVars(this.metrics)

    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (vv) {
      vv.addEventListener('resize', this.sync, { signal: this.abort.signal })
      vv.addEventListener('scroll', this.sync, { signal: this.abort.signal })
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.sync, { signal: this.abort.signal })
    }
  }

  getMetrics(): ViewportMetrics {
    return { ...this.metrics }
  }

  ensureRectVisible(rect: DOMRect, bottomPadding = 24): void {
    if (typeof window === 'undefined') return
    const vv = window.visualViewport
    const visibleTop = vv ? vv.offsetTop : 0
    const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
    if (rect.bottom + bottomPadding > visibleBottom) {
      const delta = rect.bottom + bottomPadding - visibleBottom
      window.scrollBy({ top: delta, behavior: 'smooth' })
    } else if (rect.top < visibleTop + 16) {
      const delta = rect.top - (visibleTop + 16)
      window.scrollBy({ top: delta, behavior: 'smooth' })
    }
  }

  destroy(): void {
    this.abort.abort()
    this.host.style.removeProperty('--v5-keyboard-height')
    this.host.style.removeProperty('--v5-viewport-height')
    this.host.style.removeProperty('--v5-viewport-offset-top')
  }

  private sync = (): void => {
    const next = this.measure()
    if (
      next.height === this.metrics.height &&
      next.offsetTop === this.metrics.offsetTop &&
      next.keyboardHeight === this.metrics.keyboardHeight &&
      next.keyboardOpen === this.metrics.keyboardOpen
    ) {
      return
    }
    this.metrics = next
    this.applyCssVars(next)
    this.onChange?.({ ...next })
  }

  private measure(): ViewportMetrics {
    if (typeof window === 'undefined') {
      return { height: 0, offsetTop: 0, keyboardHeight: 0, keyboardOpen: false }
    }
    const vv = window.visualViewport
    const height = Math.round(vv ? vv.height : window.innerHeight)
    const offsetTop = Math.round(vv ? vv.offsetTop : 0)
    const keyboardHeight = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0
    return {
      height,
      offsetTop,
      keyboardHeight,
      keyboardOpen: keyboardHeight > KEYBOARD_THRESHOLD_PX,
    }
  }

  private applyCssVars(metrics: ViewportMetrics): void {
    this.host.style.setProperty('--v5-keyboard-height', `${metrics.keyboardHeight}px`)
    if (metrics.height > 0) this.host.style.setProperty('--v5-viewport-height', `${metrics.height}px`)
    this.host.style.setProperty('--v5-viewport-offset-top', `${metrics.offsetTop}px`)
  }
}
