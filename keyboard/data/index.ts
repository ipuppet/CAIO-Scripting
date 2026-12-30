/** The keyboard's data hooks, actions and stores, kept apart from the views that render them. */

export { readSwitchAfterInsert, writeSwitchAfterInsert } from "./prefs"
export { runKeyboardAction } from "./run-action"
export { useKeyboardActions } from "./use-actions"
export { useCurrentClipboard, type CurrentClipboard } from "./use-clipboard"
export { useKeyboardHeight } from "./use-keyboard-height"
export { useKeyboardClips, type KeyboardClips } from "./use-clips"
