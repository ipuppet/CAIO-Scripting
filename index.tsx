import { Navigation, Script } from "scripting"
import { clipStore } from "./domain/clips"
import { actionStore } from "./domain/actions"
// Load shared stores before the view tree.  Scripting's current CommonJS
// transpiler evaluates imports in source order; importing App first can leave
// its re-exported Actions binding temporarily undefined during a cold start.
import { App, handleQuery } from "./app/app"
import { logger } from "./lib/logger"
import { errorMessage } from "./lib/errors"
import { emitClipsChanged } from "./lib/events"
import { readStored, writeStored } from "./lib/persistent"
import { t } from "./lib/i18n"

const permissionsRequestedKey = "caio.permissions.requested.v1"

async function main() {
  // Every host (app main, widget, clipboard intent) runs the same warm-up:
  // both stores settle before the view tree reads them. They are independent,
  // so the two setups run together instead of one after the other.
  await Promise.all([clipStore.initialize(), actionStore.initialize()])
  // A backup created because the schema was unreadable is announced once, here
  // rather than from a view effect: every host runs this and only the app has UI.
  const recovered = clipStore.takeRecoveryNotice()
  if (recovered)
    await Dialog.alert({
      title: t("databaseRecovered"),
      message: `${t("databaseRecoveredMessage")}\n${recovered}`
    })
  // Housekeeping runs after the store is ready but is not awaited: launch latency
  // should not depend on scanning image directories.
  void clipStore.runMaintenance().catch(error => logger.warn("CAIO maintenance failed", error))
  if (!readStored<boolean>(permissionsRequestedKey)) {
    try {
      await Script.requestAccess(["clipboard", "fileSystem"])
    } finally {
      writeStored(permissionsRequestedKey, true)
    }
  }
  Script.enableMinimize(true)
  Script.onResume(event => {
    void (async () => {
      if (event.queryParameters) await handleQuery(event.queryParameters)
      emitClipsChanged()
    })()
  })
  await handleQuery(Script.queryParameters)
  await Navigation.present({ element: <App />, modalPresentationStyle: "fullScreen" })
  if (!Script.isMinimized()) Script.exit()
}

void main().catch(async error => {
  await logger.error("Uncaught main application error", error)
  await Dialog.alert({ title: "CAIO", message: errorMessage(error) })
  Script.exit()
})
