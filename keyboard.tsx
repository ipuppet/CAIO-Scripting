/**
 * Platform entry: the custom keyboard must be presented from a root-level `keyboard.tsx`, so this
 * file only warms the stores and configures the host; the view itself lives in `keyboard/view.tsx`.
 */

import { actionStore } from "./domain/actions"
import { clipStore } from "./domain/clips"
import { getSettings } from "./domain/settings"
import { autoKeyboardHeight } from "./keyboard/clips/metrics"
import { KeyboardView } from "./keyboard/view"
import { logger } from "./lib/logger"

// Both stores settle before the first render, and the host is configured before `present`.
void (async () => {
  await Promise.all([clipStore.initialize(), actionStore.initialize()])
  const settings = getSettings()
  let initialHeight = settings.keyboardHeight
  if (settings.keyboardAutoHeight) {
    try {
      const clips = await clipStore.list("clips", "", 40)
      initialHeight = autoKeyboardHeight(settings, clips.length, settings.keyboardGrid)
    } catch (error) {
      // A failed count is not worth blocking the keyboard; the manual height still works.
      await logger.warn("Keyboard auto height query failed", error)
    }
  }
  CustomKeyboard.setToolbarVisible(false)
  CustomKeyboard.requestHeight(initialHeight)
  CustomKeyboard.present(<KeyboardView />)
})()
