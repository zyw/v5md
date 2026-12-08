import { webview } from '@kit.ArkWeb'
import { common } from '@kit.AbilityKit'
import { pasteboard } from '@kit.BasicServicesKit'
import { fileIo as fs, fileUri } from '@kit.CoreFileKit'
import { photoAccessHelper } from '@kit.MediaLibraryKit'
import { vibrator } from '@kit.SensorServiceKit'
import { systemShare } from '@kit.ShareKit'
import { uniformTypeDescriptor as utd } from '@kit.ArkData'
import { util } from '@kit.ArkTS'
import {
  createLocalAssetResponse,
  V5MD_EMBED_URL,
  V5mdBridge,
  V5mdExportPayload,
  V5mdSelectionState,
} from '../bridge/V5mdBridge'

const THEMES: string[] = ['paper', 'github', 'nord', 'tokyo-night', 'catppuccin']

@Entry
@Component
struct Index {
  private webController: webview.WebviewController = new webview.WebviewController()
  private bridge: V5mdBridge = new V5mdBridge(this.webController)

  @State selection: V5mdSelectionState = new V5mdSelectionState()
  @State editable: boolean = true
  @State currentTheme: string = 'paper'

  aboutToAppear(): void {
    this.bridge.onSelectionState = (state: V5mdSelectionState) => {
      this.selection = state
    }
    this.bridge.onHaptic = (style: string) => {
      this.triggerHaptic(style)
    }
    this.bridge.onPickImage = (callback) => {
      this.pickImage(callback)
    }
    this.bridge.onOpenLink = (url: string) => {
      this.openExternalLink(url)
    }
    this.bridge.onCopyRichText = (html: string, text: string): boolean => {
      return this.copyToPasteboard(html, text)
    }
    this.bridge.onExportFile = (payload: V5mdExportPayload) => {
      this.shareExportedFile(payload)
    }
  }

  private getAbilityContext(): common.UIAbilityContext | null {
    const ctx = this.getUIContext().getHostContext()
    return ctx ? (ctx as common.UIAbilityContext) : null
  }

  private triggerHaptic(style: string): void {
    try {
      vibrator.startVibration(
        {
          type: 'preset',
          effectId: style === 'selection' ? 'haptic.effect.soft' : 'haptic.effect.click',
          count: 1,
        },
        { id: 0, usage: 'touch' },
      )
    } catch {
      // Ignore on devices without vibration support
    }
  }

  private pickImage(callback: (url: string | null, alt: string | null) => void): void {
    const picker = new photoAccessHelper.PhotoViewPicker()
    const options = new photoAccessHelper.PhotoSelectOptions()
    options.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE
    options.maxSelectNumber = 1

    picker.select(options).then((result) => {
      if (!result.photoUris || result.photoUris.length === 0) {
        callback(null, null)
        return
      }
      const dataUrl = this.readFileUriAsDataUrl(result.photoUris[0])
      callback(dataUrl, 'photo')
    }).catch(() => {
      callback(null, null)
    })
  }

  private readFileUriAsDataUrl(uri: string): string | null {
    let file: fs.File | null = null
    try {
      file = fs.openSync(uri, fs.OpenMode.READ_ONLY)
      const stat = fs.statSync(file.fd)
      const buffer = new ArrayBuffer(stat.size)
      fs.readSync(file.fd, buffer)
      const helper = new util.Base64Helper()
      const base64 = helper.encodeToStringSync(new Uint8Array(buffer))
      const mime = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
      return `data:${mime};base64,${base64}`
    } catch {
      return null
    } finally {
      if (file) {
        try {
          fs.closeSync(file)
        } catch {
          // Ignore close failure
        }
      }
    }
  }

  private openExternalLink(url: string): void {
    const context = this.getAbilityContext()
    if (!context) {
      return
    }
    context.openLink(url, { appLinkingOnly: false }).catch(() => {
      // Fallback ignored if no browser handler is registered
    })
  }

  private copyToPasteboard(html: string, text: string): boolean {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text)
      if (html.length > 0) {
        data.addRecord(pasteboard.MIMETYPE_TEXT_HTML, html)
      }
      pasteboard.getSystemPasteboard().setDataSync(data)
      return true
    } catch {
      return false
    }
  }

  private shareExportedFile(payload: V5mdExportPayload): void {
    const context = this.getAbilityContext()
    if (!context) {
      return
    }
    const safeName = payload.fileName.replace(/[/\\]/g, '_')
    const targetPath = `${context.cacheDir}/${safeName}`
    let file: fs.File | null = null
    try {
      const helper = new util.Base64Helper()
      const bytes = helper.decodeSync(payload.base64)
      file = fs.openSync(targetPath, fs.OpenMode.CREATE | fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC)
      fs.writeSync(file.fd, bytes.buffer)
      fs.closeSync(file)
      file = null

      const utdType = payload.mimeType.includes('pdf')
        ? utd.UniformDataType.PDF
        : payload.mimeType.includes('html')
          ? utd.UniformDataType.HTML
          : utd.UniformDataType.PLAIN_TEXT
      const shareData = new systemShare.SharedData({
        utd: utdType,
        uri: fileUri.getUriFromPath(targetPath),
        title: safeName,
      })
      const controller = new systemShare.ShareController(shareData)
      controller.show(context, { previewMode: systemShare.SharePreviewMode.DEFAULT }).catch(() => {
        // Ignore share sheet cancellation
      })
    } catch {
      if (file) {
        try {
          fs.closeSync(file)
        } catch {
          // Ignore close failure
        }
      }
    }
  }

  @Builder
  ThemeMenu() {
    Menu() {
      ForEach(THEMES, (theme: string) => {
        MenuItem({ content: theme })
          .selected(this.currentTheme === theme)
          .onClick(() => {
            this.currentTheme = theme
            this.bridge.setTheme(theme)
          })
      }, (theme: string) => theme)
    }
  }

  @Builder
  ExportMenu() {
    Menu() {
      MenuItem({ content: 'Markdown' }).onClick(() => this.bridge.exportFile('markdown'))
      MenuItem({ content: 'HTML' }).onClick(() => this.bridge.exportFile('html'))
      MenuItem({ content: 'PDF' }).onClick(() => this.bridge.exportFile('pdf'))
    }
  }

  @Builder
  TopToolbar() {
    Row({ space: 4 }) {
      Button('↶', { type: ButtonType.Normal })
        .enabled(this.selection.canUndo)
        .fontSize(16)
        .fontColor(this.selection.canUndo ? '#1F2328' : '#9AA1A9')
        .backgroundColor(Color.Transparent)
        .accessibilityText('Undo')
        .onClick(() => this.bridge.undo())

      Button('↷', { type: ButtonType.Normal })
        .enabled(this.selection.canRedo)
        .fontSize(16)
        .fontColor(this.selection.canRedo ? '#1F2328' : '#9AA1A9')
        .backgroundColor(Color.Transparent)
        .accessibilityText('Redo')
        .onClick(() => this.bridge.redo())

      Blank()

      Button('大纲', { type: ButtonType.Normal })
        .fontSize(13)
        .fontColor('#1F2328')
        .backgroundColor(Color.Transparent)
        .onClick(() => this.bridge.toggleOutline())

      Button('查找', { type: ButtonType.Normal })
        .fontSize(13)
        .fontColor('#1F2328')
        .backgroundColor(Color.Transparent)
        .onClick(() => this.bridge.openFind())

      Button(this.editable ? '预览' : '编辑', { type: ButtonType.Normal })
        .fontSize(13)
        .fontColor('#1F2328')
        .backgroundColor(Color.Transparent)
        .onClick(() => {
          this.editable = !this.editable
          this.bridge.setEditable(this.editable)
        })

      Button('主题', { type: ButtonType.Normal })
        .fontSize(13)
        .fontColor('#1F2328')
        .backgroundColor(Color.Transparent)
        .bindMenu(this.ThemeMenu)

      Button('导出', { type: ButtonType.Normal })
        .fontSize(13)
        .fontColor('#1F2328')
        .backgroundColor(Color.Transparent)
        .bindMenu(this.ExportMenu)
    }
    .width('100%')
    .height(48)
    .padding({ left: 8, right: 8 })
    .backgroundColor('#FFFFFF')
    .border({ width: { bottom: 1 }, color: '#E5E7EB' })
  }

  @Builder
  ToolbarChip(label: string, active: boolean, onTap: () => void) {
    Button(label, { type: ButtonType.Normal })
      .fontSize(13)
      .fontWeight(active ? FontWeight.Bold : FontWeight.Medium)
      .fontColor(active ? '#0A59F7' : '#1F2328')
      .backgroundColor(active ? '#E8F0FE' : Color.Transparent)
      .borderRadius(6)
      .height(34)
      .padding({ left: 10, right: 10 })
      .onClick(onTap)
  }

  @Builder
  ContextualBottomToolbar() {
    Scroll() {
      Row({ space: 4 }) {
        if (this.selection.inImage) {
          this.ToolbarChip('50%', false, () => this.bridge.resizeImage(50))
          this.ToolbarChip('75%', false, () => this.bridge.resizeImage(75))
          this.ToolbarChip('100%', false, () => this.bridge.resizeImage(100))
        } else if (this.selection.inTable) {
          this.ToolbarChip('+行', false, () => this.bridge.runTableCommand('insertRowBelow'))
          this.ToolbarChip('+列', false, () => this.bridge.runTableCommand('insertColRight'))
          this.ToolbarChip('-行', false, () => this.bridge.runTableCommand('deleteRow'))
          this.ToolbarChip('-列', false, () => this.bridge.runTableCommand('deleteCol'))
          this.ToolbarChip('左对齐', this.selection.tableAlign === 'left', () => this.bridge.runTableCommand('alignLeft'))
          this.ToolbarChip('居中', this.selection.tableAlign === 'center', () => this.bridge.runTableCommand('alignCenter'))
          this.ToolbarChip('右对齐', this.selection.tableAlign === 'right', () => this.bridge.runTableCommand('alignRight'))
        } else {
          this.ToolbarChip('B', this.selection.hasFormat('bold'), () => this.bridge.execCommand('bold'))
          this.ToolbarChip('I', this.selection.hasFormat('italic'), () => this.bridge.execCommand('italic'))
          this.ToolbarChip('H1', this.selection.headingLevel === 1, () => this.bridge.execCommand('heading1'))
          this.ToolbarChip('H2', this.selection.headingLevel === 2, () => this.bridge.execCommand('heading2'))
          this.ToolbarChip('H3', this.selection.headingLevel === 3, () => this.bridge.execCommand('heading3'))
          this.ToolbarChip('无序', this.selection.hasFormat('bulletList'), () => this.bridge.execCommand('bulletList'))
          this.ToolbarChip('有序', this.selection.hasFormat('orderedList'), () => this.bridge.execCommand('orderedList'))
          this.ToolbarChip('任务', this.selection.hasFormat('taskList'), () => this.bridge.execCommand('taskList'))
          this.ToolbarChip('引用', this.selection.hasFormat('quote'), () => this.bridge.execCommand('quote'))
          this.ToolbarChip('代码', this.selection.hasFormat('code'), () => this.bridge.execCommand('code'))
          this.ToolbarChip('代码块', this.selection.hasFormat('codeBlock'), () => this.bridge.execCommand('codeBlock'))
          this.ToolbarChip('表格', false, () => this.bridge.execCommand('table'))
          this.ToolbarChip('链接', this.selection.hasFormat('link'), () => this.bridge.execCommand('link'))
          this.ToolbarChip('图片', false, () => this.bridge.execCommand('image'))
        }
      }
      .padding({ left: 8, right: 8 })
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
    .height(44)
    .backgroundColor('#F8F9FA')
    .border({ width: { top: 1 }, color: '#E5E7EB' })
  }

  build() {
    Column() {
      this.TopToolbar()

      Web({ src: V5MD_EMBED_URL, controller: this.webController })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .javaScriptProxy({
          object: this.bridge,
          name: 'V5mdHarmony',
          methodList: ['postMessage'],
          controller: this.webController,
        })
        .onInterceptRequest((event) => {
          const context = this.getAbilityContext()
          if (!context || !event) {
            return null
          }
          return createLocalAssetResponse(context.resourceManager, event.request.getRequestUrl())
        })
        .layoutWeight(1)
        .width('100%')

      if (this.editable) {
        this.ContextualBottomToolbar()
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#FFFFFF')
  }
}
