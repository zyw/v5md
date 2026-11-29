export interface ScrollSnapshot {
  scroller: HTMLElement | Window
  top: number
  left: number
}

const SCROLLABLE_OVERFLOW = /(auto|scroll|overlay)/
const IMAGE_RELEASE_TIMEOUT_MS = 1500

function isScrollableElement(element: HTMLElement): boolean {
  const inlineY = element.style.overflowY
  const inline = element.style.overflow
  if (typeof getComputedStyle === 'function') {
    const style = getComputedStyle(element)
    const overflowY = style.overflowY || inlineY
    const overflow = style.overflow || inline
    return SCROLLABLE_OVERFLOW.test(overflowY) || SCROLLABLE_OVERFLOW.test(overflow)
  }
  return SCROLLABLE_OVERFLOW.test(inlineY) || SCROLLABLE_OVERFLOW.test(inline)
}

/** Finds the nearest scrollable ancestor of `from`, falling back to `window`. */
export function findScrollContainer(from: HTMLElement): HTMLElement | Window | null {
  let current: HTMLElement | null = from
  let fallback: HTMLElement | null = null
  const body = typeof document !== 'undefined' ? document.body : null
  const root = typeof document !== 'undefined' ? document.documentElement : null

  while (current && current !== body && current !== root) {
    if (isScrollableElement(current)) {
      if (current.scrollTop > 0 || current.scrollHeight > current.clientHeight) {
        return current
      }
      fallback ??= current
    }
    current = current.parentElement
  }

  if (typeof window !== 'undefined') {
    const windowTop = window.scrollY || document.scrollingElement?.scrollTop || 0
    if (windowTop > 0) return window
  }

  return fallback ?? (typeof window !== 'undefined' ? window : null)
}

export function readScroll(target: HTMLElement | Window): { top: number; left: number } {
  if (typeof Window !== 'undefined' && target instanceof Window) {
    return {
      top: target.scrollY || document.scrollingElement?.scrollTop || 0,
      left: target.scrollX || document.scrollingElement?.scrollLeft || 0,
    }
  }
  const element = target as HTMLElement
  return { top: element.scrollTop, left: element.scrollLeft }
}

export function writeScroll(target: HTMLElement | Window, left: number, top: number): void {
  if (typeof Window !== 'undefined' && target instanceof Window) {
    const current = readScroll(target)
    if (current.top !== top || current.left !== left) {
      target.scrollTo(left, top)
    }
    return
  }
  const element = target as HTMLElement
  if (element.scrollTop !== top) element.scrollTop = top
  if (element.scrollLeft !== left) element.scrollLeft = left
}

function scheduleNextFrame(callback: () => void): {
  kind: 'raf' | 'timeout'
  id: number | ReturnType<typeof setTimeout>
} {
  if (typeof requestAnimationFrame === 'function') {
    return { kind: 'raf', id: requestAnimationFrame(callback) }
  }
  return { kind: 'timeout', id: setTimeout(callback, 0) }
}

/**
 * Preserves the outer scroll container position across full `.v5-doc` DOM
 * replacements by locking `minHeight` until layout (and pending `<img>` loads) settle.
 */
export class ScrollGuard {
  private readonly getDoc: () => HTMLElement
  private heightLocked = false
  private savedMinHeight = ''
  private scheduled: { kind: 'raf' | 'timeout'; id: number | ReturnType<typeof setTimeout> } | null = null
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null
  private releaseAbort: AbortController | null = null

  constructor(getDoc: () => HTMLElement) {
    this.getDoc = getDoc
  }

  capture(preserveScroll: boolean): ScrollSnapshot | null {
    this.cancelPendingRelease()
    if (!preserveScroll) {
      this.release()
      return null
    }
    const doc = this.getDoc()
    const scroller = findScrollContainer(doc)
    if (!scroller) {
      this.release()
      return null
    }
    const { top, left } = readScroll(scroller)
    if (top <= 0) {
      this.release()
      return null
    }
    const prevHeight = doc.offsetHeight
    if (prevHeight > 0) {
      if (!this.heightLocked) {
        this.savedMinHeight = doc.style.minHeight
        this.heightLocked = true
      }
      doc.style.minHeight = `${prevHeight}px`
    }
    return { scroller, top, left }
  }

  restore(snapshot: ScrollSnapshot | null): void {
    if (!snapshot) return
    writeScroll(snapshot.scroller, snapshot.left, snapshot.top)

    const abort = new AbortController()
    this.releaseAbort = abort
    const { signal } = abort
    let userInteracted = false
    const markUserInteracted = () => {
      userInteracted = true
    }

    const listenerTarget = snapshot.scroller
    listenerTarget.addEventListener('wheel', markUserInteracted, { passive: true, once: true, signal })
    listenerTarget.addEventListener('touchmove', markUserInteracted, { passive: true, once: true, signal })
    listenerTarget.addEventListener('pointerdown', markUserInteracted, { passive: true, once: true, signal })
    listenerTarget.addEventListener('keydown', markUserInteracted, { passive: true, once: true, signal })
    if (typeof window !== 'undefined' && listenerTarget !== window) {
      window.addEventListener('keydown', markUserInteracted, { passive: true, once: true, signal })
    }

    const syncScrollIfUninterrupted = () => {
      if (!userInteracted) writeScroll(snapshot.scroller, snapshot.left, snapshot.top)
    }

    const pendingImages = [...this.getDoc().querySelectorAll('img')].filter(
      (img) => !img.complete && Boolean(img.getAttribute('src')),
    )

    if (pendingImages.length === 0) {
      this.scheduled = scheduleNextFrame(() => {
        this.scheduled = null
        if (signal.aborted) return
        syncScrollIfUninterrupted()
        this.release()
      })
      return
    }

    this.scheduled = scheduleNextFrame(() => {
      this.scheduled = null
      if (signal.aborted) return
      syncScrollIfUninterrupted()
    })

    let remaining = pendingImages.length
    const onImageSettled = () => {
      remaining -= 1
      if (remaining > 0 || signal.aborted) return
      this.cancelScheduled()
      this.scheduled = scheduleNextFrame(() => {
        this.scheduled = null
        if (signal.aborted) return
        syncScrollIfUninterrupted()
        this.release()
      })
    }

    for (const img of pendingImages) {
      img.addEventListener('load', onImageSettled, { once: true, signal })
      img.addEventListener('error', onImageSettled, { once: true, signal })
    }

    this.fallbackTimer = setTimeout(() => {
      this.fallbackTimer = null
      if (!signal.aborted) this.release()
    }, IMAGE_RELEASE_TIMEOUT_MS)
  }

  release(): void {
    this.cancelPendingRelease()
    if (!this.heightLocked) return
    this.getDoc().style.minHeight = this.savedMinHeight
    this.savedMinHeight = ''
    this.heightLocked = false
  }

  destroy(): void {
    this.release()
  }

  private cancelScheduled(): void {
    if (!this.scheduled) return
    if (this.scheduled.kind === 'raf' && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.scheduled.id as number)
    } else {
      clearTimeout(this.scheduled.id)
    }
    this.scheduled = null
  }

  private cancelPendingRelease(): void {
    this.releaseAbort?.abort()
    this.releaseAbort = null
    this.cancelScheduled()
    if (this.fallbackTimer !== null) {
      clearTimeout(this.fallbackTimer)
      this.fallbackTimer = null
    }
  }
}
