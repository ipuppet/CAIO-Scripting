/**
 * Runs an Action from inside the keyboard extension. A `needsApp` Action cannot present its UI
 * here, so it hands the host's text to the main app; every other Action runs inline. The text
 * only travels when non-empty, leaving the pasteboard untouched for Actions that read it.
 */

import { runActionById, runActionFromHost, type Action } from "../../domain/actions"
import { getSettings } from "../../domain/settings"
import { logger } from "../../lib/logger"

export async function runKeyboardAction(action: Action): Promise<void> {
  if (getSettings().haptics) HapticFeedback.lightImpact()
  try {
    if (action.needsApp) {
      const hostText = CustomKeyboard.selectedText ?? CustomKeyboard.allText
      await runActionFromHost(action.id, { env: "keyboard", text: hostText || undefined })
    } else {
      await runActionById(action.id, { env: "keyboard" })
    }
  } catch (error) {
    await logger.error(`Keyboard action failed: ${action.id}`, error)
  }
}
