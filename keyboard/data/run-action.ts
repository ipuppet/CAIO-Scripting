/**
 * Runs an Action from inside the keyboard extension. Actions that need the main app cannot
 * present their UI here, so the caller gets a status it can surface instead of a silent log.
 */

import { runActionById, type Action } from "../../domain/actions"
import { getSettings } from "../../domain/settings"
import { logger } from "../../lib/logger"

/** `needsApp` also covers a mislabelled Action whose runtime rejects the keyboard. */
export type KeyboardActionResult = "ok" | "needsApp" | "failed"

export async function runKeyboardAction(action: Action): Promise<KeyboardActionResult> {
  if (getSettings().haptics) HapticFeedback.lightImpact()
  // The metadata is the fast path; the runtime still rejects a mislabelled Action below.
  if (action.needsApp) return "needsApp"
  try {
    await runActionById(action.id, { env: "keyboard" })
    return "ok"
  } catch (error) {
    await logger.error(`Keyboard action failed: ${action.id}`, error)
    const message = error instanceof Error ? error.message : String(error)
    return message.includes("needs the CAIO main app") ? "needsApp" : "failed"
  }
}
