# @v5md/plugin-video

English | [简体中文](README.md)

Renders ` ```video ` and ` ```audio ` fenced blocks as native browser media players.

Markdown has no built-in video syntax; v5md reuses the fenced-block convention used by chart plugins: other renderers display it as a plain code block without losing content, while v5md turns it into an interactive player.

## Install

```bash
npm install @v5md/plugin-video
```

## Usage

```ts
import { createVideoPlugin, type VideoApi } from '@v5md/plugin-video'

const editor = new Editor({
  element,
  plugins: [createVideoPlugin()],
})

// Toolbar "Video", slash menu, or command
await editor.runCommand('video.insert', 'https://cdn.example.com/clip.mp4')

const api = editor.getPlugin<VideoApi>('video')!.api
api.insert('https://cdn.example.com/clip.mp4', { poster: 'cover.jpg', title: 'Keynote replay', start: 42 })
api.insert('https://cdn.example.com/intro.mp3', { audio: true })
```

## Fence Formats

Four fence body formats are supported in order:

````md
```video
https://cdn.example.com/clip.mp4
```
````

````md
```video
[Keynote replay](https://cdn.example.com/clip.mp4)
```
````

````md
```video
src=https://cdn.example.com/clip.mp4 poster=cover.jpg title="Keynote replay" width=640px height=360px align=center start=42s
```
````

````md
```video
{"src":"https://cdn.example.com/clip.mp4","poster":"cover.jpg","title":"Keynote replay","width":640,"height":360,"align":"center","start":42}
```
````

| Field | Description |
| --- | --- |
| `src` | Direct media URL. Relative paths (e.g. `assets/clip.mp4`) resolve against the page URL |
| `poster` | Poster image shown before playback and on fallback covers |
| `title` | Caption displayed below the player and used as `aria-label` |
| `titleAlign` | Title horizontal alignment: `left`, `center` or `right`; defaults to `center` (also accepts `title-align`) |
| `width` | Player width as pixel number (e.g. `640`) or CSS length (`px`, `%`, `rem`, `em`, `vw`, etc.) |
| `height` | Player height as pixel number (e.g. `360`) or CSS length (`px`, `%`, `rem`, `em`, `vh`, etc.) |
| `align` | Horizontal alignment: `left`, `center` or `right`; defaults to `center` and takes effect with `width` |
| `start` | Start offset in seconds (`42s` or `42`); renders a `0:42` chip that seeks and plays on click |

` ```audio ` fences use the exact same syntax and render as `<audio>`.

## Options

| Option | Description |
| --- | --- |
| `name` | Plugin name (defaults to `video`) |
| `lang` | Matched fence languages (defaults to `['video', 'audio']`) |
| `toolbar` | Show "Video" and "Audio" toolbar buttons (defaults to `true`) |
| `mediaAttributes` | Extra attributes applied to `<video>` / `<audio>`, e.g. `{ muted: '', crossOrigin: 'anonymous' }` |
| `locale` | UI language: `'zh-CN'` (default) or `'en'` |

## Behavior

- Renders a native `<video controls>` element with zero extra runtime dependencies, retaining browser fullscreen, speed, and caption controls.
- Editing surrounding Markdown preserves the existing media element and playback position without reloading.
- Sets `<source type>` by extension: `mp4`, `m4v`, `webm`, `ogv`, `ogg`, `mov` for video; `mp3`, `m4a`, `aac`, `wav`, `ogg`, `opus`, `flac`, `webm` for audio.
- Unplayable sources never disappear; a cover explains why:
  - Platform share pages (Bilibili, YouTube, Douyin, etc.): v5md does not embed iframes — use a direct mp4 link;
  - Unsupported formats: switch to `mp4` or `webm`;
  - Empty fence: prompts to add a URL.
  The cover's play glyph links straight to the source URL in a new tab.
- Decode failures during playback automatically fall back to the cover instead of leaving a black box.
- Clicking player controls, the start-time chip, or the cover link never collapses into source mode; use the hover edit icon button to edit the fence source.

## Boundaries

| Scenario | Result |
| --- | --- |
| GitHub / GitLab Markdown | Renders as a code block with the URL intact |
| Copy for WeChat | WeChat only accepts its own hosted videos; fence video is omitted |
| Export HTML / PDF / Image | Export captures DOM text only; media streams are not embedded |
| Cross-origin playback | Source server must allow `Range` and CORS; configure `crossOrigin` via `mediaAttributes` |

Without this plugin installed, `video` / `audio` fences render as syntax-highlighted code blocks.
