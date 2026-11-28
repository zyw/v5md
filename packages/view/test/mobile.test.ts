import { describe, expect, it, vi } from 'vitest'
import { Editor } from '../src/index.ts'

describe('mobile layout and mode B APIs', () => {
  it('sets mobile data attributes, suppresses desktop block handle and floating table bar in mode B', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const editor = new Editor({
      element: host,
      value: '| a | b |\n| --- | --- |\n| c | d |\n',
      layout: 'mobile',
      toolbar: false,
      toolbarPlacement: 'none',
    })

    expect(editor.getLayout()).toBe('mobile')
    expect(host.dataset.layout).toBe('mobile')
    expect(host.dataset.toolbarPlacement).toBe('none')
    expect(host.querySelector('.v5-block-handle')).toBeNull()

    editor.focusAt(host.ownerDocument ? editor.getMarkdown().indexOf('c') : 0)
    expect(host.querySelector('.v5-tablebar')).toBeNull()

    editor.destroy()
    host.remove()
  })

  it('reports active formats, table state, and undo/redo flags in getSelectionState()', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const states: Array<{ formats: string[]; inTable: boolean; tableAlign: string | null }> = []
    const editor = new Editor({
      element: host,
      value: '## 标题\n\n**粗体**\n\n| a | b |\n| :---: | --- |\n| c | d |\n',
      layout: 'mobile',
      toolbar: false,
      onSelectionStateChange: (state) => {
        states.push({ formats: state.formats, inTable: state.inTable, tableAlign: state.tableAlign })
      },
    })

    editor.focusAt(editor.getMarkdown().indexOf('标题'))
    let state = editor.getSelectionState()
    expect(state.headingLevel).toBe(2)
    expect(state.formats).toContain('heading2')
    expect(state.inTable).toBe(false)
    expect(state.canUndo).toBe(false)

    editor.focusAt(editor.getMarkdown().indexOf('粗体'))
    state = editor.getSelectionState()
    expect(state.formats).toContain('bold')

    editor.focusAt(editor.getMarkdown().lastIndexOf('c'))
    state = editor.getSelectionState()
    expect(state.inTable).toBe(true)
    expect(state.tableAlign).toBe('center')
    expect(states.length).toBeGreaterThan(0)

    expect(editor.runTableCommand('insertRowBelow')).toBe(true)
    expect(editor.getSelectionState().canUndo).toBe(true)

    editor.destroy()
    host.remove()
  })

  it('saves and restores selection across external picker round-trips and runs block commands', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const editor = new Editor({
      element: host,
      value: '第一段\n\n第二段\n',
      layout: 'mobile',
      toolbar: false,
    })

    editor.focusAt(3)
    const saved = editor.saveSelection()
    editor.blur()
    editor.restoreSavedSelection(saved)
    editor.insertImageUrl('https://example.com/pic.png', 'pic')
    expect(editor.getMarkdown()).toContain('![pic](https://example.com/pic.png)')

    editor.focusAt(editor.getMarkdown().indexOf('第二段'))
    expect(editor.runBlockCommand('heading2')).toBe(true)
    expect(editor.getMarkdown()).toContain('## 第二段')

    editor.destroy()
    host.remove()
  })

  it('routes mobile preview tap and editable link popover through onOpenLink', () => {
    const onOpenLink = vi.fn()
    const host = document.createElement('div')
    document.body.append(host)
    const editor = new Editor({
      element: host,
      value: '查看 [官网](https://v5md.v5ai.xin)\n',
      layout: 'mobile',
      toolbar: false,
      onOpenLink,
    })

    const link = host.querySelector<HTMLAnchorElement>('a.v5-link')
    expect(link).not.toBeNull()

    // In editable mobile mode, single tap opens the 2-button popover instead of leaving immediately.
    link!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(onOpenLink).not.toHaveBeenCalled()
    const openBtn = host.querySelector<HTMLButtonElement>('.v5-link-popover [data-link-action="open"]')
    expect(openBtn).not.toBeNull()

    openBtn!.click()
    expect(onOpenLink).toHaveBeenCalledWith('https://v5md.v5ai.xin/')

    // In preview mobile mode, single tap opens immediately.
    editor.setEditable(false)
    const previewLink = host.querySelector<HTMLAnchorElement>('a.v5-link')!
    // Advance past repeat window by waiting or mocking Date if same URL; test a fresh URL via setMarkdown.
    editor.setMarkdown('查看 [文档](https://v5md.v5ai.xin/docs)\n')
    host
      .querySelector<HTMLAnchorElement>('a.v5-link')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(onOpenLink).toHaveBeenCalledWith('https://v5md.v5ai.xin/docs')
    expect(previewLink).not.toBeNull()

    editor.destroy()
    host.remove()
  })

  it('handles mobile IME beforeinput insertReplacementText and deleteWordBackward', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const editor = new Editor({
      element: host,
      value: 'hello wrld',
      layout: 'mobile',
      toolbar: false,
    })

    editor.focusAt('hello wrld'.length)
    const leafText = host.querySelector('[data-leaf]')?.firstChild
    expect(leafText).toBeTruthy()

    const replaceRange = document.createRange()
    replaceRange.setStart(leafText!, 6)
    replaceRange.setEnd(leafText!, 10)
    const replaceEvent = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertReplacementText',
      data: 'world',
    })
    Object.defineProperty(replaceEvent, 'getTargetRanges', { value: () => [replaceRange] })
    host.querySelector('.v5-doc')!.dispatchEvent(replaceEvent)
    expect(editor.getMarkdown()).toBe('hello world')

    const updatedText = host.querySelector('[data-leaf]')?.firstChild
    const delRange = document.createRange()
    delRange.setStart(updatedText!, 6)
    delRange.setEnd(updatedText!, 11)
    const deleteEvent = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'deleteWordBackward',
    })
    Object.defineProperty(deleteEvent, 'getTargetRanges', { value: () => [delRange] })
    host.querySelector('.v5-doc')!.dispatchEvent(deleteEvent)
    expect(editor.getMarkdown()).toBe('hello ')

    editor.destroy()
    host.remove()
  })

  it('reports inImage, resizes images by percent preset, and switches Mode A keyboard context bar', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const editor = new Editor({
      element: host,
      value: '![图](https://example.com/a.png)\n\n| a | b |\n| --- | --- |\n| c | d |\n',
      layout: 'mobile',
      toolbar: true,
      toolbarPlacement: 'keyboard',
    })

    editor.focusAt(editor.getMarkdown().indexOf('图'))
    expect(editor.getSelectionState().inImage).toBe(true)
    expect(host.querySelector('.v5-contextbar[data-context="image"]')).not.toBeNull()

    expect(editor.resizeSelectedImagePercent(50)).toBe(true)
    expect(editor.getMarkdown()).toContain('=180x')

    editor.focusAt(editor.getMarkdown().lastIndexOf('c'))
    expect(editor.getSelectionState().inTable).toBe(true)
    const tableContext = host.querySelector('.v5-contextbar[data-context="table"]')
    expect(tableContext).not.toBeNull()

    tableContext!.querySelector<HTMLButtonElement>('.v5-contextbar-back')?.click()
    expect(host.querySelector('.v5-contextbar')).toBeNull()

    editor.destroy()
    host.remove()
  })
})
