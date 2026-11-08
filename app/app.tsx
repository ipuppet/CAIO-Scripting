import { EnvironmentValuesReader, Tab, TabView, Widget, useEffect, useObservable } from "scripting"
import { ClipsPage } from "../pages/clips/clip-page"
import { ActionsPage } from "../pages/actions/action-page"
import { SettingsPage } from "../pages/settings/settings-page"
import { SearchPage } from "../pages/search/search-page"
import { clipStore, copyClip } from "../domain/clips"
import { actionStore, runActionById } from "../domain/actions"
import { getSettings } from "../domain/settings"
import { t } from "../lib/i18n"
import { emitRoute, onClipsChanged, onRoute } from "../lib/events"
import { logger } from "../lib/logger"
import { showClipLimitNotice } from "../pages/clips/clip-notice"
import { destinationFromRoute, tabIndexForSidebarTag } from "./shell"
import { WideShell } from "./wide-shell"

export async function handleQuery(query: Record<string, any>): Promise<unknown> {
  if (query.tab === "clips" || query.tab === "actions" || query.tab === "settings" || query.tab === "search")
    emitRoute(query.tab)
  if (query.copy) {
    const clip = await clipStore.get(String(query.copy))
    if (!clip) return null
    // A URL scheme / deep link has no UI to report to: log and report the miss
    // through the return value instead of handing back text that was never copied.
    if (!(await copyClip(clipStore, clip))) {
      await logger.warn("Copy request failed: clip payload is missing", { id: clip.id })
      return null
    }
    return clip.text
  }
  if (query.add) {
    const text = typeof query.text === "string" ? query.text : await Pasteboard.getString()
    if (text) {
      const clip = await clipStore.addText(text)
      await showClipLimitNotice()
      return clip
    }
  }
  // Actions read the text themselves through the native `Pasteboard`; a text
  // handed in by the URL scheme is put on the pasteboard first so that holds.
  if (query.runAction) {
    if (typeof query.text === "string") await Pasteboard.setString(query.text)
    return runActionById(String(query.runAction), { env: "app" })
  }
  return null
}

/**
 * Compact: native TabView bottom tabs + per-tab NavigationStack.
 * Regular: one app-wide three-column NavigationSplitView (see WideShell).
 */
export function App() {
  const phoneTab = useObservable(() => 0)
  const wideSelection = useObservable<string | null>(() => "clips")

  useEffect(() => {
    // The stores are already warm: `main` initializes both hosts' stores before
    // presenting the view tree, so this effect only wires the pasteboard.
    Pasteboard.onChanged = () => {
      if (!getSettings().autoSave) return
      void clipStore
        .capturePasteboard()
        .then(showClipLimitNotice)
        .catch(error => logger.warn("Unable to capture the clipboard", error))
    }
    return () => {
      Pasteboard.onChanged = null
    }
  }, [])

  useEffect(
    () =>
      onRoute(route => {
        const tag = destinationFromRoute(route)
        wideSelection.setValue(tag)
        phoneTab.setValue(tabIndexForSidebarTag(tag))
      }),
    []
  )

  // Home-screen widgets only refresh on their own schedule; coalesce app-side
  // writes into one reload so they reflect what this process just committed.
  useEffect(() => {
    let timer: number | null = null
    const unsubscribe = onClipsChanged(() => {
      if (timer !== null) return
      timer = setTimeout(() => {
        timer = null
        try {
          Widget.reloadAll()
        } catch (error) {
          void logger.warn("Unable to reload widgets", error)
        }
      }, 500)
    })
    return () => {
      unsubscribe()
      if (timer !== null) clearTimeout(timer)
    }
  }, [])

  return (
    <EnvironmentValuesReader keys={["horizontalSizeClass"]}>
      {env => {
        if (env.horizontalSizeClass === "regular") {
          return <WideShell selection={wideSelection} />
        }

        return (
          <TabView selection={phoneTab} tabViewStyle="tabBarOnly">
            <Tab title={t("clips")} systemImage="doc.on.clipboard" value={0}>
              <ClipsPage />
            </Tab>
            <Tab title={t("actions")} systemImage="bolt" value={1}>
              <ActionsPage />
            </Tab>
            <Tab title={t("settings")} systemImage="gear" value={2}>
              <SettingsPage />
            </Tab>
            <Tab title={t("search")} systemImage="magnifyingglass" role="search" value={3}>
              <SearchPage />
            </Tab>
          </TabView>
        )
      }}
    </EnvironmentValuesReader>
  )
}
