/**
 * The keyboard's view root: the top bar, the data area and the key row, wired to their hooks.
 *
 * It lives under `keyboard/` because `keyboard.tsx` is the platform-mandated entry and should
 * only warm the stores and configure the host before presenting this tree.
 */

import { VStack, useState, type VirtualNode } from "scripting"
import type { Action } from "../domain/actions"
import type { ClipCollection } from "../domain/types"
import { ActionPanel, KeyboardRow, KeyboardTopBar } from "./bar/index"
import { KeyboardClipContent } from "./clips/content"
import { runKeyboardAction, useKeyboardActions, useKeyboardClips } from "./data/index"

/** One component because the host calls `CustomKeyboard.present()` once with a single root node. */
export function KeyboardView(): VirtualNode {
  const [collection, setCollection] = useState<ClipCollection>("clips")
  // The panel replaces the data area instead of opening a sheet, which would cover the host's text field.
  const [showingActions, setShowingActions] = useState(false)
  const { pinned: pinnedActions, all: actions } = useKeyboardActions()
  const { clips, insertClip, copyClip, removeClip, moveClip, captureClipboard } = useKeyboardClips(collection)

  const runAction = (action: Action) => void runKeyboardAction(action)

  return (
    <VStack
      spacing={4}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      padding={{ horizontal: 4, bottom: 13, top: 10 }}
    >
      <KeyboardTopBar
        collection={collection}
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
