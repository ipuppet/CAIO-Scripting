import { clipStore } from "../clips"
import { actionStore, type Action } from "../actions"
import type { ClipItem } from "../types"

export type SearchResults = {
  clips: ClipItem[]
  favorites: ClipItem[]
  actions: Action[]
}

const emptyResults = (): SearchResults => ({ clips: [], favorites: [], actions: [] })

function matchesAction(action: Action, query: string): boolean {
  const needle = query.toLowerCase()
  return (
    action.name.toLowerCase().includes(needle) ||
    action.category.toLowerCase().includes(needle) ||
    action.description.toLowerCase().includes(needle)
  )
}

/** Search clips, favorites, and actions. Empty query → empty groups (search-driven UI). */
export async function searchAll(query: string): Promise<SearchResults> {
  const trimmed = query.trim()
  if (!trimmed) return emptyResults()

  const [clips, favorites, actions] = await Promise.all([
    clipStore.list("clips", trimmed, 100),
    clipStore.list("favorite", trimmed, 100),
    actionStore
      .list()
      .then(items => items.filter(action => matchesAction(action, trimmed)))
  ])

  return { clips, favorites, actions }
}
