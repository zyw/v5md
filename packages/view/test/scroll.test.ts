import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '../src/index.ts'

function waitForFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve())
    } else {
      setTimeout(resolve, 0)
    }
  })
}

describe('scroll preservation and resolveAssetUrl', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('calls focus({ preventScroll: true }) on focusSurface across focus, focusAt, and active edits', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const editor = new Editor({ element, value: 'hello world' })
    const surface = editor.getContentElement()
    const focusSpy = vi.spyOn(surface, 'focus')

    editor.focus()
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })

    focusSpy.mockClear()
    editor.focusAt(5)
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })

    focusSpy.mockClear()
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(surface)
    editor.insertText('!')
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true })

    editor.destroy()
  })

  it('preserves outer scrollTop and locks/releases minHeight during edit re-renders', async () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    scroller.style.height = '300px'
    const element = document.createElement('div')
    scroller.append(element)
    document.body.append(scroller)

    const editor = new Editor({ element, value: 'paragraph one\n\nparagraph two' })
    const doc = editor.getContentElement()

    vi.spyOn(scroller, 'scrollHeight', 'get').mockReturnValue(2000)
    vi.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(300)
    vi.spyOn(doc, 'offsetHeight', 'get').mockReturnValue(1400)

    let scrollTop = 640
    let scrollLeft = 12
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value
      },
    })
    Object.defineProperty(scroller, 'scrollLeft', {
      configurable: true,
      get: () => scrollLeft,
      set: (value: number) => {
        scrollLeft = value
      },
    })

    // Simulate browser clamping scrollTop to 0 and observing locked minHeight during replaceChildren.
    const originalReplaceChildren = doc.replaceChildren.bind(doc)
    let minHeightDuringReplace = ''
    vi.spyOn(doc, 'replaceChildren').mockImplementation((...nodes: (Node | string)[]) => {
      minHeightDuringReplace = doc.style.minHeight
      scrollTop = 0
      scrollLeft = 0
      return originalReplaceChildren(...nodes)
    })

    editor.focusAt(editor.getMarkdown().length)
    // Reset scrollTop after focusAt (which explicitly scrolls selection into view without preserving).
    scrollTop = 640
    scrollLeft = 12

    editor.insertText('x')

    expect(minHeightDuringReplace).toBe('1400px')
    expect(scroller.scrollTop).toBe(640)
    expect(scroller.scrollLeft).toBe(12)
    expect(doc.style.minHeight).toBe('1400px')

    await waitForFrame()
    expect(doc.style.minHeight).toBe('')
    expect(scroller.scrollTop).toBe(640)

    editor.destroy()
  })

  it('keeps saved minHeight intact across rapid consecutive edits and releases once settled', async () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const element = document.createElement('div')
    scroller.append(element)
    document.body.append(scroller)

    const editor = new Editor({ element, value: 'hello' })
    const doc = editor.getContentElement()
    doc.style.minHeight = '200px'

    vi.spyOn(scroller, 'scrollHeight', 'get').mockReturnValue(1800)
    vi.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(300)
    vi.spyOn(doc, 'offsetHeight', 'get').mockReturnValue(1200)
    let scrollTop = 420
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value
      },
    })

    editor.insertText('a')
    expect(doc.style.minHeight).toBe('1200px')
    editor.insertText('b')
    expect(doc.style.minHeight).toBe('1200px')

    await waitForFrame()
    expect(doc.style.minHeight).toBe('200px')
    expect(scroller.scrollTop).toBe(420)

    editor.destroy()
  })

  it('holds minHeight while rendered images are still loading and releases on load', async () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const element = document.createElement('div')
    scroller.append(element)
    document.body.append(scroller)

    const editor = new Editor({ element, value: '![pic](a.png)\n\ntext' })
    const doc = editor.getContentElement()

    vi.spyOn(scroller, 'scrollHeight', 'get').mockReturnValue(1800)
    vi.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(300)
    vi.spyOn(doc, 'offsetHeight', 'get').mockReturnValue(1000)
    let scrollTop = 500
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value
      },
    })

    // Simulate newly rendered <img> elements starting incomplete after replaceChildren.
    const originalReplaceChildren = doc.replaceChildren.bind(doc)
    let createdImage: HTMLImageElement | null = null
    let complete = false
    vi.spyOn(doc, 'replaceChildren').mockImplementation((...nodes: (Node | string)[]) => {
      const result = originalReplaceChildren(...nodes)
      createdImage = doc.querySelector('img')
      if (createdImage) {
        Object.defineProperty(createdImage, 'complete', {
          configurable: true,
          get: () => complete,
        })
      }
      scrollTop = 0
      return result
    })

    editor.insertText('!')
    expect(createdImage).not.toBeNull()
    expect(doc.style.minHeight).toBe('1000px')
    expect(scroller.scrollTop).toBe(500)

    await waitForFrame()
    expect(doc.style.minHeight).toBe('1000px')

    complete = true
    createdImage!.dispatchEvent(new Event('load'))
    await waitForFrame()
    expect(doc.style.minHeight).toBe('')
    expect(scroller.scrollTop).toBe(500)

    editor.destroy()
  })

  it('does not overwrite user scroll after wheel interaction', async () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const element = document.createElement('div')
    scroller.append(element)
    document.body.append(scroller)

    const editor = new Editor({ element, value: 'hello world' })
    const doc = editor.getContentElement()

    vi.spyOn(scroller, 'scrollHeight', 'get').mockReturnValue(1800)
    vi.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(300)
    vi.spyOn(doc, 'offsetHeight', 'get').mockReturnValue(1000)
    let scrollTop = 300
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value
      },
    })

    editor.insertText('!')
    expect(scroller.scrollTop).toBe(300)

    // User scrolls manually before the next animation frame settles.
    scrollTop = 180
    scroller.dispatchEvent(new Event('wheel'))

    await waitForFrame()
    expect(scroller.scrollTop).toBe(180)
    expect(doc.style.minHeight).toBe('')

    editor.destroy()
  })

  it('does not preserve scroll or minHeight on setMarkdown, and lets focusAt/revealFind scroll normally', () => {
    const scroller = document.createElement('div')
    scroller.style.overflowY = 'auto'
    const element = document.createElement('div')
    scroller.append(element)
    document.body.append(scroller)

    const editor = new Editor({ element, value: 'first line\n\ntarget word' })
    const doc = editor.getContentElement()

    vi.spyOn(scroller, 'scrollHeight', 'get').mockReturnValue(1800)
    vi.spyOn(scroller, 'clientHeight', 'get').mockReturnValue(300)
    vi.spyOn(doc, 'offsetHeight', 'get').mockReturnValue(1000)
    let scrollTop = 500
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value
      },
    })

    const originalReplaceChildren = doc.replaceChildren.bind(doc)
    let minHeightOnSetMarkdown = 'unset'
    vi.spyOn(doc, 'replaceChildren').mockImplementation((...nodes: (Node | string)[]) => {
      minHeightOnSetMarkdown = doc.style.minHeight
      scrollTop = 0
      return originalReplaceChildren(...nodes)
    })

    editor.setMarkdown('replaced document\n\nwith target word')
    expect(minHeightOnSetMarkdown).toBe('')
    expect(scroller.scrollTop).toBe(0)

    scrollTop = 500
    const scrollIntoViewSpy = vi.fn()
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(scrollIntoViewSpy)

    editor.focusAt(5)
    expect(scrollIntoViewSpy).toHaveBeenCalled()

    scrollIntoViewSpy.mockClear()
    scrollTop = 500
    const found = editor.findNextMatch('target')
    expect(found.hit).not.toBeNull()
    expect(scrollIntoViewSpy).toHaveBeenCalled()

    editor.destroy()
  })

  it('resolves image URLs synchronously via resolveAssetUrl and falls back to raw URL', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const resolveAssetUrl = vi.fn((url: string, kind: 'image' | 'video' | 'audio') => {
      if (kind === 'image' && url === 'attachments/demo.png') return 'asset://localhost/demo.png'
      return undefined
    })

    const editor = new Editor({
      element,
      value: '![resolved](attachments/demo.png)\n\n![raw](https://example.com/raw.png)',
      resolveAssetUrl,
    })

    const images = [...element.querySelectorAll<HTMLImageElement>('img.v5-image-preview')]
    expect(images).toHaveLength(2)
    expect(images[0].getAttribute('src')).toBe('asset://localhost/demo.png')
    expect(images[1].getAttribute('src')).toBe('https://example.com/raw.png')
    expect(resolveAssetUrl).toHaveBeenCalledWith('attachments/demo.png', 'image')
    expect(resolveAssetUrl).toHaveBeenCalledWith('https://example.com/raw.png', 'image')

    editor.destroy()
  })
})
