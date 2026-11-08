import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { clipStore, copyClip } from "./domain/clips"
import { runActionFromHost } from "./domain/actions"
import { logger } from "./lib/logger"

export const CopyClipIntent = AppIntentManager.register({
  name: "CAIOCopyClip",
  protocol: AppIntentProtocol.AppIntent,
  perform: async ({ id }: { id: string }) => {
    try {
      const clip = await clipStore.get(id)
      if (!clip) return
      if (!(await copyClip(clipStore, clip))) {
        await logger.warn("CopyClipIntent skipped: clip payload is missing", { id })
        return
      }
      Widget.reloadAll()
    } catch (error) {
      await logger.error("CopyClipIntent failed", error)
    }
  }
})

export const RunActionIntent = AppIntentManager.register({
  name: "CAIORunAction",
  protocol: AppIntentProtocol.AppIntent,
  perform: async ({ id }: { id: string }) => {
    try {
      const outcome = await runActionFromHost(id, { env: "widget", text: await Pasteboard.getString() })
      if (!outcome.openedApp) Widget.reloadAll()
    } catch (error) {
      await logger.error(`RunActionIntent failed: ${id}`, error)
    }
  }
})
