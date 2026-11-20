/**
 * The keyboard's clip content: the row list, the grid, or the empty state, filling whatever
 * height the bars leave it.
 *
 * It only measures that height and picks a view; the views own their own layout.
 */

import { GeometryReader, Spacer, Text, VStack, useState, type VirtualNode } from "scripting"
import { getSettings } from "../../domain/settings"
import type { ClipCollection, ClipItem } from "../../domain/types"
import { t } from "../../lib/i18n"
import { KeyboardClipGrid } from "./grid"
import { KeyboardClipList } from "./list"

export function KeyboardClipContent(props: {
  clips: ClipItem[]
  collection: ClipCollection
  onInsert: (clip: ClipItem) => void
  onDelete: (clip: ClipItem) => void
  onCopy?: (clip: ClipItem) => void
  onMove?: (clip: ClipItem, collection: ClipCollection) => void
}): VirtualNode {
  const { clips, collection, onInsert, onDelete, onCopy, onMove } = props
  const { keyboardGrid: grid, keyboardFontSize: fontSize } = getSettings()
  // The proxy reports 0 on the first pass, and this runtime only re-renders on state, so the measured
  // height has to land in state or the views keep the height they were given for 0.
  const [height, setHeight] = useState(0)

  if (clips.length === 0) {
    return (
      <VStack alignment="leading" spacing={10} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <Text
          font={fontSize}
          foregroundStyle="secondaryLabel"
          lineLimit={1}
          multilineTextAlignment="leading"
          frame={{ maxWidth: "infinity", alignment: "leading" }}
        >
          {t(collection === "favorite" ? "emptyFavorites" : "emptyClips")}
        </Text>
        {/* Both hints stay one line: the empty state must keep the same shape in Clips and Favorites. */}
        <Text
          font="footnote"
          foregroundStyle="secondaryLabel"
          lineLimit={2}
          multilineTextAlignment="leading"
          frame={{ maxWidth: "infinity", alignment: "leading" }}
        >
          {t(collection === "favorite" ? "emptyFavoritesHint" : "emptyClipsHint")}
        </Text>
        <Spacer minLength={0} />
      </VStack>
    )
  }

  return (
    <GeometryReader>
      {proxy => {
        if (proxy.size.height !== height) setHeight(proxy.size.height)
        return grid ? (
          <KeyboardClipGrid clips={clips} height={height} onInsert={onInsert} onDelete={onDelete} />
        ) : (
          <KeyboardClipList
            clips={clips}
            collection={collection}
            height={height}
            onInsert={onInsert}
            onDelete={onDelete}
            onCopy={onCopy}
            onMove={onMove}
          />
        )
      }}
    </GeometryReader>
  )
}
