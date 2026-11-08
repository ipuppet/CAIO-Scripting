type Listener = () => void

const clipListeners = new Set<Listener>()
const actionListeners = new Set<Listener>()
const categoryOrderListeners = new Set<Listener>()
type AppRoute = "clips" | "actions" | "settings" | "search"
const routeListeners = new Set<(route: AppRoute) => void>()
let currentRoute: AppRoute = "clips"

/** Fired when clip rows are created, edited, moved or deleted. */
export function emitClipsChanged(): void {
  for (const listener of clipListeners) listener()
}

export function onClipsChanged(listener: Listener): () => void {
  clipListeners.add(listener)
  return () => clipListeners.delete(listener)
}

export function emitActionsChanged(): void {
  for (const listener of actionListeners) listener()
}

export function onActionsChanged(listener: Listener): () => void {
  actionListeners.add(listener)
  return () => actionListeners.delete(listener)
}

/** Fired when the folder order is persisted, so All Actions can re-section. */
export function emitCategoryOrderChanged(): void {
  for (const listener of categoryOrderListeners) listener()
}

export function onCategoryOrderChanged(listener: Listener): () => void {
  categoryOrderListeners.add(listener)
  return () => categoryOrderListeners.delete(listener)
}

export function emitRoute(route: AppRoute): void {
  currentRoute = route
  for (const listener of routeListeners) listener(route)
}

export function onRoute(listener: (route: AppRoute) => void): () => void {
  routeListeners.add(listener)
  listener(currentRoute)
  return () => routeListeners.delete(listener)
}
