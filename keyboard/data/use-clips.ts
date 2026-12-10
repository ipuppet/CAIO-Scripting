/**
 * Data hook for the custom keyboard: one collection's rows, cross-process refresh, and the
 * insert / copy / delete / move actions behind them.
 *
 * The keyboard runs in its own extension process, so writes from the main app never reach this
 * process; polling `clipStore.dataVersion()` is the only way to notice a new clip.
 */

import { useCallback, useEffect, useRef, useState } from "scripting"
import { clipStore, copyClip as copyClipToPasteboard } from "../../domain/clips"
import { getSettings } from "../../domain/settings"
import type { ClipCollection, ClipItem } from "../../domain/types"
import { logger } from "../../lib/logger"
import { readSwitchAfterInsert } from "./prefs"

export interface KeyboardClips {
  /** The selected collection's rows; empty until its query lands, so no other tab's clips flash. */
  clips: ClipItem[]
  /** True once this tab's query has landed, including an empty result. */
  loaded: boolean
  /** Text is typed into the host; an image fills the pasteboard instead. */
  insertClip: (clip: ClipItem) => Promise<void>
  /** Types raw text into the host, for the pasteboard preview that has no stored clip yet. */
  insertText: (text: string) => void
  /** Puts the clip on the pasteboard without inserting it, leaving the keyboard where it is. */
  copyClip: (clip: ClipItem) => Promise<void>
  removeClip: (clip: ClipItem) => Promise<void>
  moveClip: (clip: ClipItem, target: ClipCollection) => Promise<void>
  captureClipboard: () => Promise<void>
}

const rowLimit = 40

export function useKeyboardClips(collection: ClipCollection): KeyboardClips {
  const [rows, setRows] = useState<ClipItem[]>([])
  const [loadedCollection, setLoadedCollection] = useState<ClipCollection | null>(null)
  // Setting state after unmount is a no-op that still warns in Scripting.
  const mounted = useRef(true)
  const loading = useRef(false)
  const collectionRef = useRef(collection)

  const reload = useCallback(async () => {
    // A tick that lands mid-query would stack SQLite reads; let the next one retry.
    if (loading.current) return
    loading.current = true
    const requested = collectionRef.current
    try {
      const result = await clipStore.list(requested, "", rowLimit)
      // A slow query for a tab the user already left must not overwrite the current rows.
      if (mounted.current && collectionRef.current === requested) {
        setRows(result)
        setLoadedCollection(requested)
      }
    } catch (error) {
      await logger.warn("Keyboard clips reload failed", error)
      if (mounted.current && collectionRef.current === requested) {
        setRows([])
        setLoadedCollection(requested)
      }
    } finally {
      loading.current = false
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Runs for the first tab and for every switch: the ref is set first, so `reload` queries the
  // collection the user just picked.
  useEffect(() => {
    collectionRef.current = collection
    void reload()
  }, [collection, reload])

  useEffect(() => {
    let disposed = false
    let baseline: number | null = null
    let polling = false
    const tick = async () => {
      if (disposed || polling) return
      polling = true
      try {
        const version = await clipStore.dataVersion()
        if (baseline === null) baseline = version
        else if (version !== baseline) {
          baseline = version
          await reload()
        }
      } catch (error) {
        await logger.warn("Keyboard data version poll failed", error)
      } finally {
        polling = false
      }
    }
    const timer = setInterval(() => void tick(), 1000)
    // Seed before the first tick, or a main-app write in between could be missed.
    void tick()
    return () => {
      disposed = true
      clearInterval(timer)
    }
  }, [reload])

  /** Haptics, the click and the keyboard switch every insert owes the user, in one place. */
  const afterInsert = useCallback(() => {
    const settings = getSettings()
    if (settings.haptics) HapticFeedback.lightImpact()
    CustomKeyboard.playInputClick()
    if (readSwitchAfterInsert()) CustomKeyboard.nextKeyboard()
  }, [])

  const tap = useCallback(() => {
    if (getSettings().haptics) HapticFeedback.mediumImpact()
  }, [])

  const insertText = useCallback(
    (text: string) => {
      CustomKeyboard.insertText(text)
      afterInsert()
    },
    [afterInsert]
  )

  const insertClip = useCallback(
    async (clip: ClipItem): Promise<void> => {
      if (clip.kind === "text") {
        insertText(clip.text)
        return
      }
      // An image whose file is gone resolves to false instead of falling back to text.
      let written = false
      try {
        written = await copyClipToPasteboard(clipStore, clip)
      } catch (error) {
        await logger.warn("Keyboard image insert failed", error)
      }
      if (written) afterInsert()
    },
    [insertText, afterInsert]
  )

  const copyClip = useCallback(async (clip: ClipItem): Promise<void> => {
    try {
      await copyClipToPasteboard(clipStore, clip)
    } catch (error) {
      await logger.warn("Keyboard clip copy failed", error)
    }
  }, [])

  const removeClip = useCallback(
    async (clip: ClipItem): Promise<void> => {
      tap()
      // `remove` moves the row to Trash; permanent deletion stays in the app.
      try {
        await clipStore.remove(clip.id)
        await reload()
      } catch (error) {
        // The row is still on screen, so leave the list alone and report the failure.
        await logger.error("Keyboard clip delete failed", error)
      }
    },
    [tap, reload]
  )

  // The keyboard's own favorite/unfavorite, matching the app's swipe: move to the top of the
  // other collection, then refresh this tab.
  const moveClip = useCallback(
    async (clip: ClipItem, target: ClipCollection): Promise<void> => {
      tap()
      try {
        await clipStore.move(clip.id, target, 0)
      } catch (error) {
        await logger.warn("Keyboard clip move failed", error)
      }
      // The move changed another collection, so refresh this tab's own query.
      await reload()
    },
    [tap, reload]
  )

  const captureClipboard = useCallback(async () => {
    try {
      await clipStore.capturePasteboard()
      await reload()
    } catch (error) {
      await logger.warn("Keyboard clipboard capture failed", error)
    }
  }, [reload])

  return {
    clips: loadedCollection === collection ? rows : [],
    loaded: loadedCollection === collection,
    insertClip,
    insertText,
    copyClip,
    removeClip,
    moveClip,
    captureClipboard
  }
}
