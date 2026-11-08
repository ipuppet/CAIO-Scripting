import type { Action } from "../types"
import { clipStore } from "../clips"
import { compileActionSource } from "./compile"
import { createActionContext, type ActionRun, type ActionStoreLike } from "./context"
import type { ActionStore } from "./store"

/** Environments that can present UI / run from the main app process. */
const appEnvironments: Array<ActionRun["env"]> = ["app", "clipboard", "editor"]

export class ActionRuntime {
  /** `actionStore` holds the Action files; `store` is the clip side Actions read/write. */
  constructor(
    private actionStore: ActionStore,
    private store: ActionStoreLike = clipStore
  ) {}

  async run(id: string, run: ActionRun): Promise<unknown> {
    const action = await this.actionStore.load(id)
    if (!action) throw new Error(`Action not found: ${id}`)
    if (action.needsApp && !appEnvironments.includes(run.env)) throw new Error("This action needs the CAIO main app")
    return this.execute(action, run)
  }

  private async execute(action: Action, run: ActionRun): Promise<unknown> {
    return await compileActionSource(action.source)(createActionContext(this.store, run))
  }
}
