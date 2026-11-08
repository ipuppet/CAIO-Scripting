import type { ClipCollection, ClipItem } from "./clips"

export type ActionEnvironment = "app" | "clipboard" | "editor" | "keyboard" | "widget" | "intent"

/** One CAIO Action. Metadata lives in the same single `.js` file as the source. */
export interface Action {
  id: string
  name: string
  description: string
  category: string
  icon: string
  color: string
  /** Only the main app can present this Action's UI; hosts open CAIO instead of running it. */
  needsApp: boolean
  version: number
  source: string
  /** Install-local state, not stored in the shared file. */
  pinned: boolean
  order: number
  path: string
}

/** Editable content of an Action file (no install-local state). */
export type ActionDraft = Omit<Action, "id" | "pinned" | "order" | "path">

/** A built-in Action ships with CAIO and keeps its fixed id. */
export type ActionDefinition = Omit<Action, "pinned" | "order" | "path">

/** One row of the category folder list: a category name and how many Actions it holds. */
export type CategoryRow = { id: string; name: string; count: number }

/**
 * Deliberately small: Actions are short scripts, not apps. Everything the
 * Scripting runtime already provides is used directly (`Pasteboard`, `Dialog`,
 * `ShareSheet`, `QuickLook`, `Storage`, `fetch`, …), so CAIO only wraps the one
 * thing Actions cannot do themselves: writing back through CAIO's own store.
 */
export interface ActionContext {
  env: ActionEnvironment
  /**
   * The clip the Action was triggered from, already read — from the clip list,
   * the clip editor, or the clip the host handed over. It is a snapshot, not a
   * lookup: an Action may run with no clip at all (the keyboard, a widget, or
   * the Actions tab), where this is `null`.
   */
  clip: ClipItem | null
  /**
   * The text the Action starts from: the clip's text (or the editor's unsaved
   * buffer), falling back to the clipboard when there is no clip. Always a
   * string, so an Action never has to decide where its input came from.
   */
  text: string
  /** Replaces the clip that launched the Action, inserts into the host, or sets the clipboard. */
  update(value: string): Promise<void>
  /** Up to 200 clips from `"clips"`, `"favorite"` or `"trash"`. */
  clips(collection?: ClipCollection): Promise<ClipItem[]>
}
