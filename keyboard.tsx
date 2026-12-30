/**
 * Platform entry: the custom keyboard must be presented from a root-level `keyboard.tsx`, so this
 * file only warms the stores and configures the host; the view itself lives in `keyboard/view.tsx`.
 */

import { actionStore } from "./domain/actions"
import { clipStore } from "./domain/clips"
import { getSettings } from "./domain/settings"
import { KeyboardView } from "./keyboard/view"

// Both stores settle before the first render, and the host is configured before `present`.
void (async () => {
  await Promise.all([clipStore.initialize(), actionStore.initialize()])
  const settings = getSettings()
  CustomKeyboard.setToolbarVisible(false)
  CustomKeyboard.requestHeight(settings.keyboardHeight)
  CustomKeyboard.present(<KeyboardView />)
})()
