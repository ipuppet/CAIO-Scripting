/** The keyboard's action data: the pinned row in the top bar and the full catalog in the panel. */

import { useEffect, useState } from "scripting"
import { actionStore, type Action } from "../../domain/actions"
import { logger } from "../../lib/logger"

/** The top bar scrolls, so the cap only keeps the pinned row from outweighing the fixed buttons. */
const pinnedLimit = 6

/**
 * Both action surfaces read one catalog. Pinning decides what the top bar shows;
 * the panel always lists every Action.
 */
export function useKeyboardActions(): { pinned: Action[]; all: Action[] } {
  const [all, setAll] = useState<Action[]>([])

  useEffect(() => {
    let disposed = false
    void (async () => {
      try {
        const actions = await actionStore.list()
        if (!disposed) setAll(actions)
      } catch (error) {
        await logger.warn("Keyboard actions reload failed", error)
      }
    })()
    return () => {
      disposed = true
    }
  }, [])

  const pinned = all.filter(action => action.pinned).slice(0, pinnedLimit)
  return { pinned, all }
}
