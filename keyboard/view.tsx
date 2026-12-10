/**
 * The keyboard's view root: the top bar, the data area and the key row, wired to their hooks.
 *
 * It lives under `keyboard/` because `keyboard.tsx` is the platform-mandated entry and should
 * only warm the stores and configure the host before presenting this tree.
 */

import { VStack, useEffect, useState, type VirtualNode } from "scripting"
import type { Action } from "../domain/actions"
import { getSettings } from "../domain/settings"
import type { ClipCollection } from "../domain/types"
import { t } from "../lib/i18n"
import { ActionPanel, KeyboardRow, KeyboardTopBar } from "./bar/index"
import { KeyboardClipContent } from "./clips/content"
import { autoKeyboardHeight } from "./clips/metrics"
import { runKeyboardAction, useCurrentClipboard, useKeyboardActions, useKeyboardClips } from "./data/index"

/** One component because the host calls `CustomKeyboard.present()` once with a single root node. */
export function KeyboardView(): VirtualNode {
  const [collection, setCollection] = useState<ClipCollection>("clips")
  // The panel replaces the data area instead of opening a sheet, which would cover the host's text field.
  const [showingActions, setShowingActions] = useState(false)
  // Actions that need the main app, or fail, cannot silently do nothing in a keyboard.
  const [actionNotice, setActionNotice] = useState("")
  const clipboard = useCurrentClipboard()
  const { pinned: pinnedActions, all: actions } = useKeyboardActions()
  const { clips, loaded, insertClip, insertText, copyClip, removeClip, moveClip, captureClipboard } =
    useKeyboardClips(collection)

  const runAction = (action: Action) => {
    void (async () => {
      const result = await runKeyboardAction(action)
      if (result === "needsApp") setActionNotice(`${action.name} · ${t("actionNeedsAppHint")}`)
      else if (result === "failed") setActionNotice(`${action.name} · ${t("actionFailed")}`)
    })()
  }
  const settings = getSettings()
  // The host only lays out at one fixed height; the effect asks it for the one the content needs.
  // It waits for `loaded`, so the empty first frame cannot resize the keyboard to the minimum.
  useEffect(() => {
    if (!settings.keyboardAutoHeight || !loaded || showingActions) return
    CustomKeyboard.requestHeight(autoKeyboardHeight(settings, clips.length, settings.keyboardGrid))
  }, [settings.keyboardAutoHeight, settings.keyboardGrid, loaded, clips.length, showingActions])
  // Own the dismissal too: the toast modifier is not guaranteed to call `onChanged` when it
  // times out, and a stale notice would swallow the next identical message.
  useEffect(() => {
    if (!actionNotice) return
    const timer = setTimeout(() => setActionNotice(""), 3000)
    return () => clearTimeout(timer)
  }, [actionNotice])
  // The preview is the *current* pasteboard, not a stored row, so it types the text directly.
  const insertClipboard = () => {
    if (clipboard.kind === "text" && clipboard.text) insertText(clipboard.text)
  }

  return (
    <VStack
      spacing={4}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      padding={{ horizontal: 4, bottom: 13, top: 10 }}
      toast={{
        message: actionNotice,
        isPresented: actionNotice.length > 0,
        onChanged: presented => {
          if (!presented) setActionNotice("")
        },
        duration: 2.5,
        position: "top"
      }}
    >
      <KeyboardTopBar
        collection={collection}
        clipboard={clipboard}
        onInsertClipboard={insertClipboard}
        onSelectCollection={next => {
          setCollection(next)
          setShowingActions(false)
        }}
        actions={pinnedActions}
        onRunAction={runAction}
        onToggleActionPanel={() => setShowingActions(value => !value)}
        onCaptureClipboard={() => void captureClipboard()}
        showingActions={showingActions}
      />
      {showingActions ? (
        <ActionPanel actions={actions} onRun={runAction} />
      ) : (
        <KeyboardClipContent
          clips={clips}
          collection={collection}
          onInsert={clip => void insertClip(clip)}
          onDelete={clip => void removeClip(clip)}
          onCopy={clip => void copyClip(clip)}
          onMove={(clip, target) => void moveClip(clip, target)}
        />
      )}
      <KeyboardRow />
    </VStack>
  )
}
