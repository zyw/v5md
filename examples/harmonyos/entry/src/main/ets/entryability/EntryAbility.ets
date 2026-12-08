import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit'
import { KeyboardAvoidMode, window } from '@kit.ArkUI'

export default class EntryAbility extends UIAbility {
  onCreate(_want: Want, _launchParam: AbilityConstant.LaunchParam): void {
    // Lifecycle hook
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        return
      }
      windowStage.getMainWindow().then((mainWindow) => {
        mainWindow.getUIContext().setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE)
      }).catch(() => {
        // Fallback to default window avoid behavior if unavailable
      })
    })
  }
}
