/** Persisted Actions navigation and install-local state (not part of shared Action files). */

import { emitCategoryOrderChanged } from "../../lib/events"
import { readStored, removeStored, writeStored } from "../../lib/persistent"

const categoryOrderKey = "caio.actions.categoryOrder.v1"
const createdCategoriesKey = "caio.actions.categories.v1"
const lastCategoryKey = "caio.actions.lastCategory.v1"
const pinnedKey = "caio.actions.pinned.v1"
const actionOrderKey = "caio.actions.order.v1"
const deletedBuiltinsKey = "caio.actions.deletedBuiltins.v1"

function getCategoryOrder(): string[] {
  const value = readStored<string[]>(categoryOrderKey)
  return Array.isArray(value) ? value.filter(item => typeof item === "string") : []
}

export function setCategoryOrder(order: string[]): void {
  writeStored(categoryOrderKey, order)
  emitCategoryOrderChanged()
}

/** Categories explicitly created before they contain an Action. */
export function getCreatedCategories(): string[] {
  const value = readStored<string[]>(createdCategoriesKey)
  return Array.isArray(value) ? value.filter(item => typeof item === "string" && item.trim().length > 0) : []
}

export function addCreatedCategory(name: string): void {
  const trimmed = name.trim()
  if (!trimmed) return
  const categories = getCreatedCategories()
  if (categories.includes(trimmed)) return
  writeStored(createdCategoriesKey, [...categories, trimmed])
}

/** Merge discovered categories with saved order (saved first, then new names sorted). */
export function orderedCategories(discovered: string[]): string[] {
  const saved = getCategoryOrder()
  const known = new Set(discovered)
  const ordered = saved.filter(name => known.has(name))
  const rest = discovered.filter(name => !ordered.includes(name)).sort((a, b) => a.localeCompare(b))
  return [...ordered, ...rest]
}

export function getLastCategory(): string | null {
  const value = readStored<string>(lastCategoryKey)
  return typeof value === "string" && value.length > 0 ? value : null
}

export function setLastCategory(category: string | null): void {
  if (!category) removeStored(lastCategoryKey)
  else writeStored(lastCategoryKey, category)
}

export function getPinnedIds(): Set<string> {
  const value = readStored<string[]>(pinnedKey)
  return new Set(Array.isArray(value) ? value.filter(item => typeof item === "string") : [])
}

export function setPinnedId(id: string, pinned: boolean): void {
  const ids = getPinnedIds()
  if (pinned) ids.add(id)
  else ids.delete(id)
  writeStored(pinnedKey, [...ids])
}

export function getActionOrder(): Record<string, number> {
  const value = readStored<Record<string, number>>(actionOrderKey)
  if (!value || typeof value !== "object") return {}
  const order: Record<string, number> = {}
  for (const [id, index] of Object.entries(value))
    if (typeof index === "number" && Number.isFinite(index)) order[id] = index
  return order
}

export function setActionOrder(ids: string[]): void {
  const order = getActionOrder()
  ids.forEach((id, index) => {
    order[id] = index
  })
  writeStored(actionOrderKey, order)
}

/** Built-ins the user explicitly deleted; they must not be reseeded on the next launch. */
export function getDeletedBuiltinIds(): Set<string> {
  const value = readStored<string[]>(deletedBuiltinsKey)
  return new Set(Array.isArray(value) ? value.filter(item => typeof item === "string") : [])
}

export function markBuiltinDeleted(id: string): void {
  const ids = getDeletedBuiltinIds()
  if (ids.has(id)) return
  ids.add(id)
  writeStored(deletedBuiltinsKey, [...ids])
}

export function clearDeletedBuiltinIds(): void {
  writeStored(deletedBuiltinsKey, [])
}
