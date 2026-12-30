import { NavigationSplitView, Script, useEffect, useObservable, type VirtualNode } from "scripting"
import { readPreferredCollection, rememberPreferredCollection } from "../domain/collection-preference"
import { useClipsSession } from "../pages/clips/clip-page"
import { useActionsSession } from "../pages/actions/action-page"
import { SettingsDetail, SettingsRoot } from "../pages/settings/settings-page"
import { useSearchSession } from "../pages/search/search-page"
import { AppSidebar, parseSidebarTag } from "./shell"

/**
 * One app-wide three-column NavigationSplitView for regular width.
 *
 * Sidebar: global destinations only (Clips, Favorites, Actions, Search, Settings).
 * Content / detail follow the module (clips list|editor; actions folders|grid;
 * search results|pick; settings list|page).
 */
export function WideShell({ selection }: { selection: Observable<string | null> }) {
  const dest = parseSidebarTag(selection.value)
  const clipsCollection = dest === "favorite" ? "favorite" : "clips"
  const clips = useClipsSession(clipsCollection)
  const actions = useActionsSession()
  const search = useSearchSession()
  const settingsPane = useObservable<string | null>(() => null)

  useEffect(() => {
    if (dest !== "settings") settingsPane.setValue(null)
  }, [dest])

  useEffect(() => {
    if (dest === "clips" || dest === "favorite") rememberPreferredCollection(dest)
  }, [dest])

  // The keyboard can switch the shared tab while this app is minimized; pick that up on return.
  useEffect(() => {
    return Script.onResume(() => {
      const current = parseSidebarTag(selection.value)
      if (current !== "clips" && current !== "favorite") return
      const preferred = readPreferredCollection()
      if (preferred !== current) selection.setValue(preferred)
    })
  }, [selection])

  let content: VirtualNode
  let detail: VirtualNode

  if (dest === "clips" || dest === "favorite") {
    content = clips.content({ wide: true, showCollectionPicker: false })
    detail = clips.detail()
  } else if (dest === "actions") {
    content = actions.content(true)
    detail = actions.detail()
  } else if (dest === "search") {
    content = search.content(true)
    detail = search.detail()
  } else {
    content = <SettingsRoot split selection={settingsPane} />
    detail = <SettingsDetail key={settingsPane.value ?? "empty"} pane={settingsPane.value} />
  }

  return (
    <NavigationSplitView sidebar={<AppSidebar selection={selection} />} content={content}>
      {detail}
    </NavigationSplitView>
  )
}
