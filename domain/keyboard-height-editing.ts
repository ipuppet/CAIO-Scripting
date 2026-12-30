/**
 * Tells the keyboard process that the height editor is open, so it can poll the height quickly
 * only while the user is actually adjusting it.
 *
 * The marker is a short-lived timestamp instead of a boolean: the main app refreshes it while the
 * editor is open and clears it on close, and the keyboard ignores a stale one, so a killed app
 * cannot leave fast polling behind.
 */

import { readStored, writeStored } from "../lib/persistent"

const key = "caio.keyboard.heightEditing.v1"

/** The marker is refreshed once a second; this leaves room for a missed beat. */
export const heightEditingLeaseMs = 3000

export function markKeyboardHeightEditing(): void {
  writeStored(key, Date.now())
}

export function clearKeyboardHeightEditing(): void {
  writeStored(key, 0)
}

export function isKeyboardHeightEditing(now = Date.now()): boolean {
  const stamp = Number(readStored<number>(key) ?? 0)
  return Number.isFinite(stamp) && stamp > 0 && now - stamp < heightEditingLeaseMs
}
