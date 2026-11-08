import { Path } from "scripting"

/**
 * Every persistent CAIO path descends from one root inside the app-group
 * container. The literal used to be rebuilt in the clips store, the actions
 * store and the logger independently; renaming the folder or moving the
 * container must now change exactly one line.
 */
const appDirectoryName = "CAIO"

/** Root of all CAIO data: database, media files, logs and action scripts. */
export const appRoot = Path.join(FileManager.appGroupDocumentsDirectory, appDirectoryName)

/** Where action `.js` files live, next to — not inside — the clips database files. */
export const actionsRoot = Path.join(appRoot, "actions")
