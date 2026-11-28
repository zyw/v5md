# v5md WeChat Official Account Release Kit

English | [简体中文](README.md)

All assets needed for publishing a v5md article on WeChat Official Accounts: copy, titles/abstracts, cover images, and a pre-publish checklist. Content reflects the repository state as of `0.0.4` (2026-11-12).

| File | Description |
| --- | --- |
| [`v5md-公众号文案.md`](v5md-公众号文案.md) | Title options, abstract, and ready-to-paste body copy |
| [`images/cover-235x1-dark@2x.png`](images/cover-235x1-dark@2x.png) | Primary cover 1800×766 (2.35:1, for upload) |
| [`images/cover-235x1-dark.png`](images/cover-235x1-dark.png) | Primary cover 900×383 (for preview) |
| [`images/cover-1x1-dark@2x.png`](images/cover-1x1-dark@2x.png) | Share cover 766×766 (1:1, for upload) |
| [`images/cover-235x1-light@2x.png`](images/cover-235x1-light@2x.png) | Light alternate cover (Mist background) |
| [`images/`](images/) | SVG sources for all covers (edit SVG and re-export for text/color changes) |
| [`screenshots/`](screenshots/) | 6 Demo screenshots cropped to 1080px width |
| [`preview.html`](preview.html) | WeChat layout preview (phone frame, open in browser) |
| [`发布清单.md`](发布清单.md) | Upload steps and pre-publish checklist |

## Three-Step Publishing

1. **Choose title and abstract**: Pick from the top section of the copy document; keep the abstract under 120 characters.
2. **Upload covers**: Use `cover-235x1-dark@2x.png` (2.35:1) as the primary cover and `cover-1x1-dark@2x.png` (1:1) as the share thumbnail (or `cover-235x1-light@2x.png` for a light style).
3. **Paste body**: Open `v5md-公众号文案.md`, copy everything after `<!-- 正文开始 -->` into the WeChat editor, insert images from `screenshots/` at the 4 marked placeholders, and remove those 4 placeholder lines.

## Cover Notes

- **Primary cover**: Dark gradient with a mint highlight over "按需显形" and a tilted white editor window showing `##` and `**` — demonstrating "markers appear on demand".
- **Light variant**: Mist background + dark ink typography with a dark-mode editor window.
- **1:1 share thumbnail**: Stacked layout with `##` + caret in the top right, remaining legible even at 100×100.

## Links

- GitHub: <https://github.com/zyw/v5md>
- Demo: <https://v5md-demo.v5ai.xin>
- Homepage: <https://v5md.v5ai.xin>

> External links in WeChat article bodies are not clickable by default. Put GitHub / Demo links in "Read More" (阅读原文), auto-replies, or account menus, and keep plain-text URLs in the body.

## Re-exporting Covers

Covers are SVG sources exported to PNG via `rsvg-convert`; see [`brand/guidelines.md`](../../brand/guidelines.md) for brand colors and wordmark rules:

```bash
cd docs/weixin/images
rsvg-convert -w 1800 -h 766 cover-235x1-dark.svg -o cover-235x1-dark@2x.png
rsvg-convert -w 900  -h 383 cover-235x1-dark.svg -o cover-235x1-dark.png
```
