/**
 * Runs an Action from inside the keyboard extension. Actions that need the main app cannot
 * present their UI here and are rejected by the runtime.
 */

import { runActionById, type Action } from "../../domain/actions"
import { getSettings } from "../../domain/settings"
import { logger } from "../../lib/logger"

export async function runKeyboardAction(action: Action): Promise<void> {
  if (getSettings().haptics) HapticFeedback.lightImpact()
  try {
    await runActionById(action.id, { env: "keyboard" })
  } catch (error) {
    await logger.error(`Keyboard action failed: ${action.id}`, error)
  }
}
