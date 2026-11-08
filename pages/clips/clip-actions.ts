import { clipStore, copyClip } from "../../domain/clips"
import type { ClipItem } from "../../domain/types"
import { actionStore, getActionRuntime, type Action } from "../../domain/actions"
import { alertError } from "../../lib/errors"
import { t } from "../../lib/i18n"
import { pickClipAction } from "./clip-action-sheet"

/** Environments an Action can be started from a clip; `app` is the clip list, `editor` the clip editor. */
export type ClipActionEnvironment = "clipboard" | "editor"

/**
 * How many Actions the clip menu lists directly before the rest move behind
 * "All Actions". The rows sit under Copy/Share/Tag, so a short list keeps the
 * common clip commands one glance away.
 */
export const inlineActionCount = 3

export interface ClipActionMenuHandlers {
  /** Loads every Action once, for the "All Actions" / "Run Action…" entry. */
  onPickAction: () => void
  /** Runs one Action against the clip and then reloads the host's list. */
  onRunAction: (action: Action) => void
}

/**
 * Runs one Action in the given environment, returning whatever text it produced.
 *
 * The clip and its text travel on the run, so `ctx.clip` / `ctx.text` are the
 * clip the user acted on rather than whatever the pasteboard happens to hold.
 */
async function runAction(
  action: Action,
  options: { env: ClipActionEnvironment; clip: ClipItem | null; text?: string | null }
) {
  const result = await getActionRuntime().run(action.id, {
    env: options.env,
    clip: options.clip,
    text: options.text ?? options.clip?.text ?? null
  })
  return typeof result === "string" ? result : null
}

/**
 * Runs a clip Action and reports the failure itself, so every menu row that
 * offers an Action — the inline rows and the "All Actions" sheet — fails the
 * same way. Callers chain their own reload after the promise settles.
 */
export async function runClipAction(options: {
  action: Action
  env: ClipActionEnvironment
  clip: ClipItem | null
  /** Starting text when it differs from `clip.text`, e.g. the editor's unsaved buffer. */
  text?: string | null
}): Promise<string | null> {
  try {
    return await runAction(options.action, options)
  } catch (error) {
    await alertError(t("actionFailed"), error)
    return null
  }
}

/**
 * Asks which Action to run for a clip, then runs it. The clip list and the clip
 * editor both offer this menu; the environment and the starting text differ, so
 * both stay with the caller.
 *
 * The picker *is* the Actions tab (see `clip-action-sheet`), not a lookalike or
 * a text action sheet, so a clip Action is found in the same folders, in the
 * same order, as on that tab. The sheet is presented, `present` resolves once it
 * is gone, and only then does the Action run — otherwise an Action that presents
 * UI would be doing it from a dismissed sheet's stack.
 *
 * Returns whatever the Action produced, or null when the sheet was dismissed
 * without a pick or the Action failed.
 */
export async function pickAndRunAction(options: {
  env: ClipActionEnvironment
  clip: ClipItem | null
  text?: string | null
}): Promise<string | null> {
  const action = await pickClipAction()
  if (action === null) return null
  return runClipAction({ ...options, action })
}

/**
 * Menu rows for the Actions the clip menu lists directly: the first
 * {@link inlineActionCount} in catalog order, each running immediately.
 */
export async function inlineClipActions(): Promise<Action[]> {
  const actions = await actionStore.list()
  return actions.slice(0, inlineActionCount)
}

/**
 * The clip menu's Action entries: the inline rows run an Action directly, and
 * "All Actions" opens the complete catalog in a sheet.
 */
export function clipActionMenu(options: {
  env: ClipActionEnvironment
  clip: ClipItem | null
  /** Starting text when it differs from `clip.text`, e.g. the editor's unsaved buffer. */
  text?: string | null
  onReload: () => Promise<void>
}): ClipActionMenuHandlers {
  return {
    onPickAction: () => {
      void pickAndRunAction(options)
    },
    onRunAction: action => {
      // The menu dismisses before this runs, and a failed Action has already
      // been reported, so the reload is all that is left to do.
      void runClipAction({ ...options, action }).then(options.onReload)
    }
  }
}

/**
 * Copy handler shared by every row and preview that offers "Copy".
 *
 * Resolves to whether the clipboard was actually written: an image clip whose
 * file is gone resolves to `false`, which the caller surfaces as an error.
 */
export function copyClipRow(clip: ClipItem): Promise<boolean> {
  return copyClip(clipStore, clip)
}
