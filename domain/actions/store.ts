import { Path } from "scripting"
import { logger } from "../../lib/logger"
import { emitActionsChanged } from "../../lib/events"
import { removeIfExists } from "../../lib/files"
import { actionsRoot } from "../../lib/paths"
import type { Action, ActionDefinition, ActionDraft } from "../types"
import { builtins, retiredBuiltinIds } from "./builtins"
import { compileActionSource } from "./compile"
import { exportedFileSuffix, parseActionFile, serializeActionFile } from "./format"
import {
  getActionOrder,
  getDeletedBuiltinIds,
  getPinnedIds,
  markBuiltinDeleted,
  setActionOrder,
  setPinnedId
} from "./prefs"

const fileExtension = ".js"

const defaultSource = `module.exports = async function () {
  return (await Pasteboard.getString()) || ""
}
`

export class ActionStore {
  readonly root: string
  private readonly notifyChanges: boolean
  private initialized = false
  /** In-flight seed — prevents re-entrant initialize from save→emit→list mid-loop. */
  private seeding: Promise<void> | null = null

  // Same defaults as ClipStore: a temporary root (tests, self-test) never
  // notifies, so pointed-at-a-temp-dir stores stay silent without extra wiring.
  constructor(root = actionsRoot, notifyChanges = root === actionsRoot) {
    this.root = root
    this.notifyChanges = notifyChanges
  }

  private actionPath(id: string): string {
    if (id.startsWith(".") || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid action identifier")
    return Path.join(this.root, id + fileExtension)
  }

  private async readDraft(id: string): Promise<ActionDraft | null> {
    const path = this.actionPath(id)
    if (!(await FileManager.exists(path))) return null
    return parseActionFile(await FileManager.readAsString(path), id)
  }

  /** Serializes one Action file to a temp name, then moves it into place. */
  private async writeDraft(id: string, draft: ActionDraft): Promise<void> {
    compileActionSource(draft.source)
    const destination = this.actionPath(id)
    const temporary = Path.join(this.root, `.tmp-${UUID.string()}${fileExtension}`)
    try {
      await FileManager.createDirectory(this.root, true)
      await FileManager.writeAsString(temporary, serializeActionFile(draft))
      await removeIfExists(destination)
      await FileManager.rename(temporary, destination)
    } finally {
      try {
        await removeIfExists(temporary)
      } catch {
        /* best effort */
      }
    }
  }

  private async seedBuiltin(builtin: ActionDefinition): Promise<boolean> {
    if (getDeletedBuiltinIds().has(builtin.id)) return false
    let existing: ActionDraft | null = null
    try {
      existing = await this.readDraft(builtin.id)
    } catch {
      /* A corrupted built-in file is replaced below. */
    }
    // Versions are per-Action: a bump in the definition refreshes just that file.
    // Earlier global build numbers therefore get rewritten down to v1 once.
    if (existing && existing.version === builtin.version) return false
    await this.writeDraft(builtin.id, builtin)
    return true
  }

  /** Deletes built-ins this build no longer ships, so an upgrade removes them from existing installs. */
  private async retireBuiltins(): Promise<number> {
    let removed = 0
    for (const id of retiredBuiltinIds) {
      try {
        const path = this.actionPath(id)
        if (!(await FileManager.exists(path))) continue
        await removeIfExists(path)
        removed++
      } catch (error) {
        await logger.warn(`Unable to retire built-in action ${id}`, error)
      }
    }
    return removed
  }

  private async seedBuiltins(): Promise<number> {
    let repaired = await this.retireBuiltins()
    for (const builtin of builtins) {
      try {
        if (await this.seedBuiltin(builtin)) repaired++
      } catch (error) {
        await logger.warn(`Unable to seed built-in action ${builtin.id}`, error)
      }
    }
    return repaired
  }

  async initialize(): Promise<void> {
    if (this.initialized) return
    if (this.seeding) {
      await this.seeding
      return
    }
    this.seeding = (async () => {
      await FileManager.createDirectory(this.root, true)
      const repaired = await this.seedBuiltins()
      if (repaired > 0) await logger.info(`CAIO repaired ${repaired} built-in action(s)`)
      this.initialized = true
    })()
    try {
      await this.seeding
    } finally {
      this.seeding = null
    }
  }

  /** Repair missing/outdated built-ins after the first initialize (e.g. wiped disk). */
  async ensureBuiltins(): Promise<number> {
    await this.initialize()
    const repaired = await this.seedBuiltins()
    if (repaired > 0 && this.notifyChanges) emitActionsChanged()
    return repaired
  }

  private decorate(id: string, draft: ActionDraft, path: string): Action {
    return {
      ...draft,
      id,
      path,
      pinned: getPinnedIds().has(id),
      order: getActionOrder()[id] ?? Number.MAX_SAFE_INTEGER
    }
  }

  /**
   * Readiness rule matching `ClipStore`: every public method awaits setup on
   * its own, so a host can call any of them without initializing first. For
   * Actions that also means the built-in seed/repair pass, which `initialize`
   * alone does not redo.
   */
  private async ready(): Promise<void> {
    await this.ensureBuiltins()
  }

  async list(): Promise<Action[]> {
    await this.ready()
    const names = await FileManager.readDirectory(this.root)
    const actions: Action[] = []
    for (const name of names) {
      if (!name.endsWith(fileExtension) || name.startsWith(".")) continue
      const id = name.slice(0, -fileExtension.length)
      try {
        const draft = await this.readDraft(id)
        if (draft) actions.push(this.decorate(id, draft, this.actionPath(id)))
      } catch (error) {
        await logger.error(`Unable to load action ${name}`, error)
      }
    }
    return actions.sort(
      (a, b) => a.category.localeCompare(b.category) || a.order - b.order || a.name.localeCompare(b.name)
    )
  }

  async load(id: string): Promise<Action | null> {
    await this.ready()
    const draft = await this.readDraft(id)
    return draft ? this.decorate(id, draft, this.actionPath(id)) : null
  }

  async save(action: Action): Promise<void> {
    await this.ready()
    await this.writeDraft(action.id, action)
    if (this.notifyChanges) emitActionsChanged()
  }

  async create(name: string, category = "General"): Promise<Action> {
    await this.ready()
    const id = UUID.string()
    const draft: ActionDraft = {
      name: name.trim(),
      description: "",
      category: category.trim() || "General",
      icon: "bolt",
      color: "systemBlue",
      needsApp: false,
      version: 1,
      source: defaultSource
    }
    await this.writeDraft(id, draft)
    if (this.notifyChanges) emitActionsChanged()
    return (await this.load(id))!
  }

  async remove(id: string): Promise<void> {
    await this.ready()
    const path = this.actionPath(id)
    await removeIfExists(path)
    // Built-ins are seeded again on every launch; remember the deletion so they stay gone.
    if (id.startsWith("builtin-")) markBuiltinDeleted(id)
    if (this.notifyChanges) emitActionsChanged()
  }

  /** Copies the single Action file to a human-readable `.caio.js` for sharing. */
  async export(id: string): Promise<string> {
    const action = await this.load(id)
    if (!action) throw new Error("Action not found")
    const safeName = action.name.replaceAll(/[\\/:*?"<>|]+/g, "-").trim() || "Action"
    const destination = Path.join(FileManager.temporaryDirectory, `${safeName}${exportedFileSuffix}`)
    await removeIfExists(destination)
    await FileManager.copyFile(action.path, destination)
    return destination
  }

  async inspectImport(path: string): Promise<ActionDraft> {
    const fallbackName = (
      Path.basename(path)
        .replace(/\.caio\.js$/i, "")
        .replace(/\.js$/i, "") || "Action"
    ).trim()
    const draft = parseActionFile(await FileManager.readAsString(path), fallbackName)
    compileActionSource(draft.source)
    return draft
  }

  async install(draft: ActionDraft): Promise<Action> {
    await this.ready()
    const id = UUID.string()
    await this.writeDraft(id, draft)
    if (this.notifyChanges) emitActionsChanged()
    return (await this.load(id))!
  }

  async setPinned(id: string, pinned: boolean): Promise<void> {
    setPinnedId(id, pinned)
    if (this.notifyChanges) emitActionsChanged()
  }

  /** Persists install-local ordering (the order is not part of the shared file). */
  async reorderIds(orderedIds: string[]): Promise<void> {
    setActionOrder(orderedIds)
    if (this.notifyChanges) emitActionsChanged()
  }

  async reload(): Promise<void> {
    this.initialized = false
    this.seeding = null
    await this.initialize()
    await this.ensureBuiltins()
  }
}

/**
 * The shared instance, exported the way `clipStore` is. Building it only records
 * its root — no directory is touched here — so importing the module stays free of
 * I/O like `new ClipStore()` does; the first `initialize()` does the work.
 */
export const actionStore = new ActionStore()
