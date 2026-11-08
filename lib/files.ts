/** Removes a file or directory when it exists; a missing path is a success, not an error. */
export async function removeIfExists(path: string): Promise<void> {
  if (await FileManager.exists(path)) await FileManager.remove(path)
}
