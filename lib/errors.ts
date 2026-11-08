/**
 * The single conversion of an unknown thrown value into display text.
 *
 * React and Scripting reject non-`Error` values from user code, so every catch
 * block used to repeat `error instanceof Error ? error.message : String(error)`.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Shows an alert whose message is the failure text of `error`. */
export async function alertError(title: string, error: unknown): Promise<void> {
  await Dialog.alert({ title, message: errorMessage(error) })
}
