/**
 * CAIO preferences live in the script's private Storage domain, so other
 * scripts installed in Scripting cannot read them.
 */

export function readStored<T>(key: string): T | null {
  return Storage.get<T>(key)
}

export function writeStored<T>(key: string, value: T): void {
  Storage.set(key, value)
}

export function removeStored(key: string): void {
  Storage.remove(key)
}
