import type { ActionContext, ClipCollection, ClipItem } from "../types"

export interface ActionStoreLike {
  get(id: string): Promise<ClipItem | null>
  update(id: string, patch: { text?: string }): Promise<unknown>
  list(collection?: ClipCollection, search?: string, limit?: number): Promise<ClipItem[]>
}

/**
 * How an Action was started. `clip` is the clip it was triggered from — the
 * whole record, because an Action reads the trigger (kind, tag, image,
 * timestamps), not just its id. `text` is the starting text when the caller
 * already knows it, notably the clip editor's unsaved buffer, which no store
 * lookup could see.
 */
export interface ActionRun {
  env: ActionContext["env"]
  clip?: ClipItem | null
  text?: string | null
}

/**
 * The context is only what Scripting cannot give an Action on its own: writing
 * the result back through CAIO (clip row, keyboard insert, pasteboard) and
 * reading CAIO's clip history. `env`, `Pasteboard`, `Dialog`, … are native.
 */
export function createActionContext(store: ActionStoreLike, run: ActionRun): ActionContext {
  const { env } = run
  const clip = run.clip ?? null
  const clipId = clip?.id ?? null
  return {
    env,
    clip,
    // The caller's text wins (it may be an unsaved buffer); otherwise the clip
    // supplies it, and only then does the pasteboard stand in.
    text: run.text ?? clip?.text ?? "",
    async update(value) {
      if (clipId) await store.update(clipId, { text: value })
      else if (env === "keyboard") CustomKeyboard.insertText(value)
      else await Pasteboard.setString(value)
    },
    clips: (collection: ClipCollection = "clips") => store.list(collection, "", 200)
  }
}
