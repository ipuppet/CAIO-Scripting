/**
 * The pasteboard's current contents, for the keyboard's top-bar preview.
 *
 * A keyboard extension gets no reliable change notification for pasteboard edits made in
 * other apps, so this polls the change count (the same pattern as the clip store) and only
 * reads the payload when it actually changed.
 */

import { useEffect, useState } from "scripting"
import { logger } from "../../lib/logger"

export interface CurrentClipboard {
  /** Null when the pasteboard is empty or holds something the bar cannot preview. */
  kind: "text" | "image" | null
  text: string
}

const emptyClipboard: CurrentClipboard = { kind: null, text: "" }

export function useCurrentClipboard(): CurrentClipboard {
  const [clipboard, setClipboard] = useState<CurrentClipboard>(emptyClipboard)

  useEffect(() => {
    let disposed = false
    let polling = false
    let baseline: number | null = null

    const tick = async () => {
      // A tick that lands mid-read would stack pasteboard reads; let the next one retry.
      if (disposed || polling) return
      polling = true
      try {
        const change = await Pasteboard.changeCount
        if (change === baseline) return

        let next = emptyClipboard
        // Image first, matching `clipStore.capturePasteboard`: an image copy often also
        // carries a text representation (file URL or alt text).
        if (await Pasteboard.hasImages) next = { kind: "image", text: "" }
        else if (await Pasteboard.hasStrings) next = { kind: "text", text: (await Pasteboard.getString()) ?? "" }

        // Record the change count only after a successful read, so a transient failure
        // retries on the next tick instead of leaving the preview stale.
        baseline = change
        if (!disposed)
          setClipboard(current => (current.kind === next.kind && current.text === next.text ? current : next))
      } catch (error) {
        await logger.warn("Keyboard clipboard poll failed", error)
      } finally {
        polling = false
      }
    }

    void tick()
    const timer = setInterval(() => void tick(), 1000)
    return () => {
      disposed = true
      clearInterval(timer)
    }
  }, [])

  return clipboard
}
