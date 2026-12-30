import { EnvironmentValuesReader, Tab, TabView, Widget, useEffect, useObservable } from "scripting"
import { ClipsPage } from "../pages/clips/clip-page"
import { ActionsPage } from "../pages/actions/action-page"
import { SettingsPage } from "../pages/settings/settings-page"
import { SearchPage } from "../pages/search/search-page"
import { clipStore } from "../domain/clips"
import { readPreferredCollection } from "../domain/collection-preference"
import { getSettings } from "../domain/settings"
import { t } from "../lib/i18n"
import { onClipsChanged } from "../lib/events"
import { logger } from "../lib/logger"
import { showClipLimitNotice } from "../pages/clips/clip-notice"
import { WideShell } from "./wide-shell"

/**
 * Compact: native TabView bottom tabs + per-tab NavigationStack.
 * Regular: one app-wide three-column NavigationSplitView (see WideShell).
 */
export function App() {
  const phoneTab = useObservable(() => 0)
  const wideSelection = useObservable<string | null>(() => readPreferredCollection())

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
