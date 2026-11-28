import { createApp, h, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import type { Editor, V5mdPlugin } from '@v5md/view'
import { V5Editor } from '../src/index'

const plugin: V5mdPlugin = {
  name: 'vue-playground-plugin',
  commands: {
    'vue-playground.insert': {
      run: ({ insertText }) => insertText('!'),
    },
  },
  toolbar: [
    {
      id: 'vue-playground.insert',
      command: 'vue-playground.insert',
      label: '插件按钮',
      icon: '<svg></svg>',
      group: 'inline',
      order: 25,
    },
  ],
}

describe('@v5md/vue plugins', () => {
  it('passes plugins through to the editor', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const markdown = ref('hi')
    let editor: Editor | null = null
    const app = createApp({
      render: () =>
        h(V5Editor, {
          modelValue: markdown.value,
          plugins: [plugin],
          'onUpdate:modelValue': (next: string) => {
            markdown.value = next
          },
          onReady: (instance: Editor) => {
            editor = instance
          },
        }),
    })
    app.mount(host)
    await nextTick()
    const button = host.querySelector<HTMLButtonElement>('button[data-item-id="vue-playground.insert"]')
    expect(button).not.toBeNull()
    expect(editor?.getPlugin('vue-playground-plugin')).toBeDefined()

    button?.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
    expect(markdown.value).toBe('!hi')

    app.unmount()
    host.remove()
  })

  it('falls back to text paste when clipboard has an image and onUploadImage is omitted', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const markdown = ref('')
    const app = createApp({
      render: () =>
        h(V5Editor, {
          modelValue: markdown.value,
          'onUpdate:modelValue': (next: string) => {
            markdown.value = next
          },
        }),
    })
    app.mount(host)
    await nextTick()

    const surface = host.querySelector('.v5md')
    const event = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: {
        files: [new File(['png'], 'shot.png', { type: 'image/png' })],
        getData: (type: string) => (type === 'text/plain' ? 'pasted text' : ''),
      },
    })
    surface?.dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
    expect(markdown.value).toBe('pasted text')

    app.unmount()
    host.remove()
  })
})
