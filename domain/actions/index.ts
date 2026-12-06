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
