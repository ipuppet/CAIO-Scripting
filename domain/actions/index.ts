import { Script } from "scripting"
import { compileActionSource } from "./compile"
import type { ActionRun } from "./context"
import {
  exportedFileSuffix,
  parseActionFile,
  parseActionHeader,
  serializeActionFile,
  serializeActionHeader
} from "./format"
import { ActionStore, actionStore } from "./store"
import { ActionRuntime } from "./runtime"

export type { Action, ActionDraft } from "../types"
export type { ActionRun } from "./context"
export {
  ActionStore,
  actionStore,
  ActionRuntime,
  compileActionSource,
  exportedFileSuffix,
  parseActionFile,
  parseActionHeader,
  serializeActionFile,
  serializeActionHeader
}

/**
 * Value of the pseudo-category that matches every Action. A domain value rather
 * than a view detail: the folder list, the card grid and the create command all
 * compare against it, and none of them should have to import each other.
 */
export const allCategory = "__all__"

// Mirrors ../clips: `actionStore` is the exported instance, read the same way
// `clipStore` is. The runtime is the one lazily-built companion, because it
// needs the store and nothing here should run before the first Action runs.
let runtimeSingleton: ActionRuntime | null = null

export function getActionRuntime(): ActionRuntime {
  runtimeSingleton ??= new ActionRuntime(actionStore)
  return runtimeSingleton
}

export function runActionById(id: string, run: ActionRun): Promise<unknown> {
  return getActionRuntime().run(id, run)
}

type HostEnv = Extract<ActionRun["env"], "keyboard" | "widget" | "intent">

/** Host extensions: open the main app for Actions that need UI, else run locally. */
export async function runActionFromHost(
  id: string,
  run: Omit<ActionRun, "env"> & { env: HostEnv; text?: string | null }
): Promise<{ openedApp: true } | { openedApp: false; result: unknown }> {
  const action = await actionStore.load(id)
  if (action?.needsApp) {
    const query: Record<string, string> = { runAction: id }
    // An absent text leaves the pasteboard alone, so the Action can still read it.
    if (run.text) query.text = run.text
    await Safari.openURL(Script.createRunSingleURLScheme("CAIO", query))
    return { openedApp: true }
  }
  const result = await getActionRuntime().run(id, run)
  return { openedApp: false, result }
}
