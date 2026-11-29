import { describe, expect, it } from 'vitest'
import { Editor } from '@v5md/view'
import {
  createVideoPlugin,
  extensionOf,
  isPlatformPageUrl,
  parseVideoBlock,
  serializeVideoBlock,
  videoTypeFor,
  type VideoApi,
} from '../src/index.ts'

const F = '`'.repeat(3)
const fence = (lang: string, body: string): string => F + lang + '\n' + body + '\n' + F + '\n'

function mount(markdown: string, plugins = [createVideoPlugin()]) {
  const element = document.createElement('div')
  document.body.append(element)
  const editor = new Editor({ element, value: markdown, outline: false, toolbar: false, plugins })
  return { element, editor }
}

describe('@v5md/plugin-video', () => {
  it('detects extensions and MIME types', () => {
    expect(extensionOf('https://cdn.x/a/clip.MP4?token=1')).toBe('mp4')
    expect(extensionOf('clip.v2.webm')).toBe('webm')
    expect(extensionOf('https://cdn.x/clip')).toBe('')
    expect(videoTypeFor('clip.mp4')).toBe('video/mp4')
    expect(videoTypeFor('clip.webm')).toBe('video/webm')
    expect(videoTypeFor('clip.mp3')).toBe('audio/mpeg')
    expect(videoTypeFor('clip.webm?x=1')).toBe('video/webm')
    expect(videoTypeFor('clip.exe')).toBeNull()
  })

  it('flags platform share pages but not direct media links', () => {
    expect(isPlatformPageUrl('https://www.bilibili.com/video/BV1xx411c7mD')).toBe(true)
    expect(isPlatformPageUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true)
    expect(isPlatformPageUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(true)
    expect(isPlatformPageUrl('https://vimeo.com/76979871')).toBe(false)
    expect(isPlatformPageUrl('https://cdn.x/clip.mp4')).toBe(false)
    expect(isPlatformPageUrl('not a url')).toBe(false)
  })

  it('parses bare URLs, links, key=value and JSON bodies', () => {
    expect(parseVideoBlock('clip.mp4')).toMatchObject({ src: 'clip.mp4', kind: 'video', hasSource: true, start: 0 })
    expect(parseVideoBlock('  https://cdn.x/a.mp4\n')).toMatchObject({ src: 'https://cdn.x/a.mp4' })
    expect(parseVideoBlock('[演示](clip.mp4)')).toMatchObject({ src: 'clip.mp4', title: '演示' })
    expect(parseVideoBlock('src=clip.mp4 poster="cover one.png" start=12s')).toMatchObject({
      src: 'clip.mp4',
      poster: 'cover one.png',
      start: 12,
    })
    expect(parseVideoBlock('{"src":"clip.mp4","title":"t","start":7}')).toMatchObject({
      src: 'clip.mp4',
      title: 't',
      start: 7,
    })
    expect(parseVideoBlock('', 'audio')).toMatchObject({ kind: 'audio', hasSource: false, reason: 'missing-src' })
  })

  it('keeps unplayable sources with a reason instead of dropping them', () => {
    expect(parseVideoBlock('https://www.bilibili.com/video/BV1xx411c7mD')).toMatchObject({ reason: 'platform-url' })
    expect(parseVideoBlock('clip.avi')).toMatchObject({ reason: 'unsupported', hasSource: true })
    expect(parseVideoBlock('')).toMatchObject({ reason: 'missing-src' })
    expect(parseVideoBlock('{bad json')).toMatchObject({ reason: 'missing-src' })
  })

  it('parses align with center as default and applies it to the preview', () => {
    expect(parseVideoBlock('clip.mp4').align).toBe('center')
    expect(parseVideoBlock('src=clip.mp4 align=left').align).toBe('left')
    expect(parseVideoBlock('src=clip.mp4 align=RIGHT').align).toBe('right')
    expect(parseVideoBlock('src=clip.mp4 align=bogus').align).toBe('center')
    expect(parseVideoBlock('{"src":"clip.mp4","align":"right"}').align).toBe('right')
    expect(serializeVideoBlock('clip.mp4', { align: 'right' })).toBe('src=clip.mp4 align=right')
    expect(serializeVideoBlock('clip.mp4', { align: 'center' })).toBe('src=clip.mp4')
    const { element, editor } = mount(fence('video', 'src=clip.mp4 width=640 align=left'))
    expect(element.querySelector<HTMLElement>('.v5-video-preview')?.dataset.align).toBe('left')
    editor.setMarkdown(fence('video', 'src=clip.mp4 width=640'))
    expect(element.querySelector<HTMLElement>('.v5-video-preview')?.dataset.align).toBe('center')
    editor.destroy()
  })

  it('parses titleAlign with center as default and applies it to the caption', async () => {
    expect(parseVideoBlock('clip.mp4').titleAlign).toBe('center')
    expect(parseVideoBlock('src=clip.mp4 titleAlign=bogus').titleAlign).toBe('center')
    expect(parseVideoBlock('src=clip.mp4 titleAlign=left').titleAlign).toBe('left')
    expect(parseVideoBlock('src=clip.mp4 title-align=RIGHT').titleAlign).toBe('right')
    expect(parseVideoBlock('{"src":"clip.mp4","titleAlign":"right"}').titleAlign).toBe('right')
    expect(parseVideoBlock('{"src":"clip.mp4","title-align":"left"}').titleAlign).toBe('left')
    expect(serializeVideoBlock('clip.mp4', { title: '演示', titleAlign: 'center' })).toBe('src=clip.mp4 title=演示')
    expect(serializeVideoBlock('clip.mp4', { title: '演示', titleAlign: 'left' })).toBe(
      'src=clip.mp4 title=演示 titleAlign=left',
    )
    expect(serializeVideoBlock('clip.mp4', { title: '演示', titleAlign: 'right' })).toBe(
      'src=clip.mp4 title=演示 titleAlign=right',
    )

    const { element, editor } = mount(fence('video', 'src=clip.mp4 title=演示'))
    const video = element.querySelector<HTMLVideoElement>('.v5-video-preview > video')!
    const caption = element.querySelector<HTMLElement>('.v5-video-caption')!
    expect(caption.dataset.align).toBe('center')

    // Editing nearby text preserves the player and caption alignment.
    editor.setMarkdown('# t\n\n' + fence('video', 'src=clip.mp4 title=演示'))
    expect(element.querySelector('.v5-video-preview > video')).toBe(video)
    expect(element.querySelector<HTMLElement>('.v5-video-caption')?.dataset.align).toBe('center')

    editor.setMarkdown(fence('video', 'src=clip.mp4 title=演示 titleAlign=left'))
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(element.querySelector<HTMLElement>('.v5-video-caption')?.dataset.align).toBe('left')

    editor.setMarkdown(fence('video', 'src=clip.mp4 title=演示 title-align=right'))
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(element.querySelector<HTMLElement>('.v5-video-caption')?.dataset.align).toBe('right')

    const api = editor.getPlugin<VideoApi>('video')?.api
    editor.setMarkdown('')
    expect(api?.insert('clip.mp4', { title: 'API', titleAlign: 'left' })).toBe(true)
    expect(editor.getMarkdown()).toContain('title=API titleAlign=left')
    expect(element.querySelector<HTMLElement>('.v5-video-caption')?.dataset.align).toBe('left')

    editor.setMarkdown('')
    await editor.runCommand('video.insert', 'clip.mp4', { title: 'CMD', titleAlign: 'right' })
    expect(editor.getMarkdown()).toContain('title=CMD titleAlign=right')
    expect(element.querySelector<HTMLElement>('.v5-video-caption')?.dataset.align).toBe('right')

    editor.destroy()
  })

  it('round-trips through serializeVideoBlock', () => {
    const source = serializeVideoBlock('clip.mp4', { poster: 'cover one.png', title: '演示', start: 12.4 })
    expect(source).toBe('src=clip.mp4 poster="cover one.png" title=演示 start=12s')
    expect(parseVideoBlock(source)).toMatchObject({ src: 'clip.mp4', poster: 'cover one.png', start: 12 })
  })

  it('renders a video fence as a native player', () => {
    const { element, editor } = mount('# t\n\n' + fence('video', 'src=clip.mp4 start=12s'))
    const video = element.querySelector<HTMLVideoElement>('.v5-video-preview > video')
    expect(video).not.toBeNull()
    expect(video?.querySelector('source')?.getAttribute('src')).toBe('clip.mp4')
    expect(video?.querySelector('source')?.getAttribute('type')).toBe('video/mp4')
    expect(video?.hasAttribute('controls')).toBe(true)
    expect(video?.getAttribute('preload')).toBe('metadata')
    expect(element.querySelector('.v5-video-start')?.textContent).toBe('0:12')
    editor.destroy()
  })

  it('renders an audio fence inside an audio element', () => {
    const { element, editor } = mount(fence('audio', 'song.mp3'))
    const audio = element.querySelector<HTMLAudioElement>('.v5-video-preview > audio')
    expect(audio?.querySelector('source')?.getAttribute('type')).toBe('audio/mpeg')
    expect(element.querySelector<HTMLElement>('.v5-video-preview')?.dataset.videoKind).toBe('audio')
    editor.destroy()
  })

  it('renders a cover with the reason for platform URLs', () => {
    const { element, editor } = mount(fence('video', 'https://www.bilibili.com/video/BV1xx411c7mD'))
    expect(element.querySelector('video')).toBeNull()
    const cover = element.querySelector('.v5-video-cover')
    expect(cover).not.toBeNull()
    expect(cover?.querySelector('.v5-video-reason')?.textContent).toContain('mp4')
    expect(cover?.querySelector('.v5-video-url')?.textContent).toBe('https://www.bilibili.com/video/BV1xx411c7mD')
    editor.destroy()
  })

  it('resolves video, audio, and poster URLs synchronously via Editor resolveAssetUrl', () => {
    const element = document.createElement('div')
    document.body.append(element)
    const map: Record<string, string> = {
      'media/clip.mp4': 'blob:https://app.local/clip-1',
      'media/cover.jpg': 'blob:https://app.local/cover-1',
      'media/voice.mp3': 'blob:https://app.local/voice-1',
    }
    const calls: Array<{ url: string; kind: string }> = []
    const editor = new Editor({
      element,
      value:
        fence('video', 'src=media/clip.mp4 poster=media/cover.jpg') +
        '\n' +
        fence('audio', 'media/voice.mp3') +
        '\n' +
        fence('video', 'src=https://www.bilibili.com/video/BV1xx411c7mD poster=media/cover.jpg'),
      outline: false,
      toolbar: false,
      plugins: [createVideoPlugin()],
      resolveAssetUrl: (url, kind) => {
        calls.push({ url, kind })
        return map[url]
      },
    })

    const video = element.querySelector<HTMLVideoElement>('.v5-video-preview > video')
    expect(video?.getAttribute('poster')).toBe('blob:https://app.local/cover-1')
    expect(video?.querySelector('source')?.getAttribute('src')).toBe('blob:https://app.local/clip-1')
    expect(video?.querySelector('source')?.getAttribute('type')).toBe('video/mp4')

    const audio = element.querySelector<HTMLAudioElement>('.v5-video-preview > audio')
    expect(audio?.querySelector('source')?.getAttribute('src')).toBe('blob:https://app.local/voice-1')
    expect(audio?.querySelector('source')?.getAttribute('type')).toBe('audio/mpeg')

    const coverPoster = element.querySelector<HTMLImageElement>('.v5-video-cover .v5-video-poster')
    expect(coverPoster?.getAttribute('src')).toBe('blob:https://app.local/cover-1')

    expect(calls).toContainEqual({ url: 'media/clip.mp4', kind: 'video' })
    expect(calls).toContainEqual({ url: 'media/cover.jpg', kind: 'image' })
    expect(calls).toContainEqual({ url: 'media/voice.mp3', kind: 'audio' })

    // Updating metadata keeps the same player instance without recreating it.
    editor.setMarkdown(fence('video', 'src=media/clip.mp4 poster=media/cover.jpg title=Updated'))
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(element.querySelector('video source')?.getAttribute('src')).toBe('blob:https://app.local/clip-1')
    expect(element.querySelector('video')?.getAttribute('aria-label')).toBe('Updated')

    editor.destroy()
  })

  it('keeps one player across edits and swaps it when the source changes', () => {
    const { element, editor } = mount(fence('video', 'a.mp4'))
    const source = () => element.querySelector('video source')?.getAttribute('src')
    expect(source()).toBe('a.mp4')
    // Metadata changes keep one player on screen.
    editor.setMarkdown('# t\n\n' + fence('video', 'src=a.mp4 title=演示'))
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(source()).toBe('a.mp4')
    expect(element.querySelector('video')?.getAttribute('aria-label')).toBe('演示')
    // A new src swaps the player and leaves no stale element behind.
    editor.setMarkdown('# t\n\n' + fence('video', 'b.mp4'))
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(source()).toBe('b.mp4')
    editor.destroy()
  })

  it('inserts a fence from the toolbar command and the API', async () => {
    const { element, editor } = mount('')
    await editor.runCommand('video.insert', 'clip.mp4')
    expect(editor.getMarkdown()).toContain('src=clip.mp4')
    const api = editor.getPlugin<VideoApi>('video')?.api
    expect(api?.insert('song.mp3', { audio: true, start: 30 })).toBe(true)
    expect(editor.getMarkdown()).toContain('src=song.mp3 start=30s')
    expect(element.querySelector('[data-command="video.insert"], [aria-label="视频"]')).toBeTruthy()
    editor.destroy()
  })

  it('inserts an audio fence from the audio toolbar button and command', async () => {
    const { element, editor } = mount('')
    const button = element.querySelector<HTMLButtonElement>('button[data-item-id="video.insert.audio"]')
    expect(button).not.toBeNull()
    button?.click()
    await Promise.resolve()
    expect(editor.getMarkdown()).toContain(F + 'audio\n')
    editor.setMarkdown('')
    await editor.runCommand('video.insert.audio', 'song.mp3')
    expect(editor.getMarkdown()).toContain(F + 'audio\nsrc=song.mp3\n' + F)
    editor.destroy()
  })

  it('rejects unsafe URL schemes in src and poster', () => {
    expect(parseVideoBlock('javascript:alert(1).avi')).toMatchObject({ reason: 'unsupported' })
    expect(parseVideoBlock('javascript:alert(1)')).toMatchObject({ reason: 'unsupported' })
    expect(parseVideoBlock('src=clip.mp4 poster="javascript:alert(1)"')).toMatchObject({
      src: 'clip.mp4',
      poster: undefined,
    })

    const { element, editor } = mount(fence('video', 'javascript:alert(1).avi'))
    expect(element.querySelector('video')).toBeNull()
    expect(element.querySelector('.v5-video-cover a')).toBeNull()
    expect(element.querySelector('.v5-video-cover')).not.toBeNull()
    editor.destroy()
  })

  it('leaves the default code block alone when the lang is not matched', () => {
    const { element, editor } = mount(fence('json', '{"a":1}'))
    expect(element.querySelector('.v5-video')).toBeNull()
    expect(element.querySelector('.v5-code')).not.toBeNull()
    editor.destroy()
  })

  it('keeps players playable on mousedown and enters source mode only via the edit button', () => {
    const { element, editor } = mount(
      fence('video', 'src=clip.mp4 start=12s') +
        '\n' +
        fence('audio', 'song.mp3') +
        '\n' +
        fence('video', 'https://www.bilibili.com/video/BV1xx411c7mD'),
    )
    const videoBlock = element.querySelectorAll<HTMLElement>('.v5-video')[0]!
    const audioBlock = element.querySelectorAll<HTMLElement>('.v5-video')[1]!
    const coverBlock = element.querySelectorAll<HTMLElement>('.v5-video')[2]!

    const videoEl = videoBlock.querySelector<HTMLVideoElement>('video')!
    const startChip = videoBlock.querySelector<HTMLButtonElement>('.v5-video-start')!
    const audioEl = audioBlock.querySelector<HTMLAudioElement>('audio')!
    const coverGlyph = coverBlock.querySelector<HTMLAnchorElement>('a.v5-video-glyph')!

    const videoMouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    videoEl.dispatchEvent(videoMouseDown)
    expect(videoMouseDown.defaultPrevented).toBe(false)
    expect(videoBlock.classList.contains('v5-active')).toBe(false)

    const chipMouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    startChip.dispatchEvent(chipMouseDown)
    expect(videoBlock.classList.contains('v5-active')).toBe(false)

    const audioMouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    audioEl.dispatchEvent(audioMouseDown)
    expect(audioMouseDown.defaultPrevented).toBe(false)
    expect(audioBlock.classList.contains('v5-active')).toBe(false)

    const glyphMouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    coverGlyph.dispatchEvent(glyphMouseDown)
    expect(glyphMouseDown.defaultPrevented).toBe(false)
    expect(coverBlock.classList.contains('v5-active')).toBe(false)

    // Clicking the hover edit button enters source mode.
    const editBtn = videoBlock.querySelector<HTMLButtonElement>('.v5-video-edit')!
    expect(editBtn.getAttribute('aria-label')).toBe('编辑源码')
    editBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(element.querySelectorAll<HTMLElement>('.v5-video')[0]?.classList.contains('v5-active')).toBe(true)

    // Keyboard activation (detail === 0) on the edit button also activates source mode.
    const audioEditBtn = element
      .querySelectorAll<HTMLElement>('.v5-video')[1]!
      .querySelector<HTMLButtonElement>('.v5-video-edit')!
    audioEditBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))
    expect(element.querySelectorAll<HTMLElement>('.v5-video')[1]?.classList.contains('v5-active')).toBe(true)

    // Locale updates edit button aria-label.
    const enMount = mount(fence('video', 'clip.mp4'), [createVideoPlugin({ locale: 'en' })])
    expect(enMount.element.querySelector('.v5-video-edit')?.getAttribute('aria-label')).toBe('Edit source')
    enMount.editor.destroy()

    editor.destroy()
  })

  it('guards @v5md/view onMouseDown even if mousedown reaches host from a video element', () => {
    const { element, editor } = mount(fence('video', 'clip.mp4'))
    const block = element.querySelector<HTMLElement>('.v5-video')!
    const preview = block.querySelector<HTMLElement>('.v5-video-preview')!
    const syntheticVideo = document.createElement('video')
    preview.append(syntheticVideo)

    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    syntheticVideo.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(block.classList.contains('v5-active')).toBe(false)
    editor.destroy()
  })

  it('parses, serializes, and applies width and height in-place', () => {
    expect(parseVideoBlock('src=clip.mp4 width=640 height=360')).toMatchObject({
      src: 'clip.mp4',
      width: '640px',
      height: '360px',
    })
    expect(parseVideoBlock('src=clip.mp4 width=75% height=24rem')).toMatchObject({
      width: '75%',
      height: '24rem',
    })
    expect(parseVideoBlock('{"src":"clip.mp4","width":480,"height":"270px"}')).toMatchObject({
      width: '480px',
      height: '270px',
    })
    expect(parseVideoBlock('src=clip.mp4 width=-20 height=0')).toMatchObject({
      width: undefined,
      height: undefined,
    })
    expect(parseVideoBlock('src=clip.mp4 width="calc(100%)" height="10px;background:red"')).toMatchObject({
      width: undefined,
      height: undefined,
    })

    const serialized = serializeVideoBlock('clip.mp4', { width: 640, height: '360px', title: '演示' })
    expect(serialized).toBe('src=clip.mp4 title=演示 width=640px height=360px')
    expect(parseVideoBlock(serialized)).toMatchObject({ width: '640px', height: '360px' })

    const { element, editor } = mount(fence('video', 'src=clip.mp4 width=640 height=360'))
    const preview = element.querySelector<HTMLElement>('.v5-video-preview')!
    const video = element.querySelector<HTMLVideoElement>('.v5-video-preview > video')!
    expect(preview.style.width).toBe('640px')
    expect(video.style.height).toBe('360px')

    // Editing nearby text keeps the exact same <video> element and its dimensions.
    editor.setMarkdown('# t\n\n' + fence('video', 'src=clip.mp4 width=640 height=360'))
    expect(element.querySelector('.v5-video-preview > video')).toBe(video)
    expect(preview.style.width).toBe('640px')
    expect(video.style.height).toBe('360px')

    // Changing dimensions updates styles and clears removed dimensions.
    editor.setMarkdown(fence('video', 'src=clip.mp4 width=80%'))
    const nextPreview = element.querySelector<HTMLElement>('.v5-video-preview')!
    const nextVideo = element.querySelector<HTMLVideoElement>('.v5-video-preview > video')!
    expect(element.querySelectorAll('video')).toHaveLength(1)
    expect(nextPreview.style.width).toBe('80%')
    expect(nextVideo.style.height).toBe('')

    // API insert also accepts width/height.
    const api = editor.getPlugin<VideoApi>('video')?.api
    editor.setMarkdown('')
    expect(api?.insert('song.mp3', { audio: true, width: '320px', height: 48 })).toBe(true)
    expect(editor.getMarkdown()).toContain('width=320px height=48px')
    expect(element.querySelector<HTMLElement>('.v5-video-preview-audio')?.style.width).toBe('320px')
    expect(element.querySelector<HTMLAudioElement>('.v5-video-preview-audio > audio')?.style.height).toBe('48px')

    editor.destroy()
  })
})
