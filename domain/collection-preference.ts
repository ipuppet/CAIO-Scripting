/**
 * The clips/favorites tab choice shared by the main app and the custom keyboard.
 *
 * Both processes read it when their view mounts and write it when the user switches tabs, so
 * switching in either place is what the other shows next time.
 */

import { readStored, writeStored } from "../lib/persistent"

export type PreferredCollection = "clips" | "favorite"

const key = "caio.collection.v1"

export function readPreferredCollection(): PreferredCollection {
  return readStored<string>(key) === "favorite" ? "favorite" : "clips"
}

/** Trash is a separate screen, not a remembered tab, so only the two primary collections persist. */
export function rememberPreferredCollection(collection: string): void {
  if (collection === "clips" || collection === "favorite") writeStored(key, collection)
}
