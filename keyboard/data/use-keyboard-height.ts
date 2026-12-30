/**
 * Applies height changes made in Settings to the keyboard while it is on screen.
 *
 * The keyboard runs in its own extension process and has no change notification for the main
 * app's writes, so it polls the persisted height at a short interval. That keeps dragging the
 * height slider live instead of waiting for the keyboard to be presented again.
 */

import { useEffect } from "scripting"
import { isKeyboardHeightEditing } from "../../domain/keyboard-height-editing"
import { getSettings } from "../../domain/settings"

/** Follows a slider drag; used only while the height editor is open. */
const editingIntervalMs = 50

/** The same low-frequency poll the other keyboard cross-process hooks use. */
const idleIntervalMs = 1000

export function useKeyboardHeight(): void {
  useEffect(() => {
    let applied = getSettings().keyboardHeight
    let timer: ReturnType<typeof setTimeout> | undefined
    let disposed = false

    const tick = () => {
      if (disposed) return
      const next = getSettings().keyboardHeight
      if (next !== applied) {
        applied = next
        CustomKeyboard.requestHeight(next)
      }
      schedule()
    }
    const schedule = () => {
      timer = setTimeout(tick, isKeyboardHeightEditing() ? editingIntervalMs : idleIntervalMs)
    }

    schedule()
    return () => {
      disposed = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [])
}
