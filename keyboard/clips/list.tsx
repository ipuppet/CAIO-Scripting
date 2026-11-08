import { Group, HStack, ScrollView, VStack, type VirtualNode } from "scripting"
import type { ClipCollection, ClipItem } from "../../domain/types"
import { clipCommandButton, clipDeleteButton, clipRowBody, clipRowCommands } from "../../pages/clips/clip-row"

/** One margin above and below the rows, so they clear the bars by the same amount the grid does. */
const dataInset = 6
const rowGap = 6
/** The least a row may shrink to and still show its thumbnail, title and tag. */
const rowMinHeight = 56

/**
 * The keyboard's clip list: the rows of one collection inside the data area.
 *
 * Rows share the area, so a short list fills it; once they cannot all fit at their minimum height
 * the rest scroll, rather than shrinking under it and overlapping.
 */
export function KeyboardClipList(props: {
  clips: ClipItem[]
  collection: ClipCollection
  /** The space between the bars, measured by whoever places the list. */
  height: number
  onInsert: (clip: ClipItem) => void
  onDelete: (clip: ClipItem) => void
  onCopy?: (clip: ClipItem) => void
  onMove?: (clip: ClipItem, collection: ClipCollection) => void
}): VirtualNode {
  const { clips, collection, height, onInsert, onDelete, onCopy, onMove } = props

  const listHeight = Math.max(height - dataInset * 2, 0)
  const shared = (listHeight - rowGap * (clips.length - 1)) / clips.length
  const rowHeight = Math.max(shared, rowMinHeight)

  return (
    <ScrollView>
      <VStack alignment="leading" spacing={rowGap} padding={{ vertical: dataInset }}>
        {clips.map(clip => (
          <VStack key={clip.id} frame={{ maxWidth: "infinity", height: rowHeight }}>
            <ClipRow
              clip={clip}
              collection={collection}
              onInsert={() => onInsert(clip)}
              onCopy={() => onCopy?.(clip)}
              onRemove={() => onDelete(clip)}
              onMove={target => onMove?.(clip, target)}
            />
          </VStack>
        ))}
      </VStack>
    </ScrollView>
  )
}

/**
 * One row, built from the app's row: `clipRowBody` renders the content and the menu reuses the
 * app's Delete row, so a clip reads the same in both lists. What differs is what a tap does —
 * insert instead of open — and the swipes, which are the keyboard's own commands.
 */
function ClipRow(props: {
  clip: ClipItem
  collection: ClipCollection
  onInsert: () => void
  onRemove: () => void
  onMove: (collection: ClipCollection) => void
  onCopy: () => void
}): VirtualNode {
  const { clip, collection, onInsert, onRemove, onMove, onCopy } = props
  const commands = clipRowCommands(collection)
  const moveFavorite = () => onMove(collection === "favorite" ? "clips" : "favorite")
  return (
    <HStack
      spacing={10}
      padding={{ vertical: 10 }}
      frame={{ maxWidth: "infinity", minHeight: rowMinHeight }}
      alignment="top"
      background={{ light: "rgba(242,242,247,0.98)" as const, dark: "rgba(28,28,30,0.98)" as const }}
      clipShape={{ type: "rect", cornerRadius: 12 }}
      contentShape={{ type: "rect", cornerRadius: 12 }}
      onTapGesture={onInsert}
      contextMenu={{
        menuItems: (
          <Group>
            {clipDeleteButton(onRemove)}
            {clipCommandButton(commands.moveFavorite, moveFavorite)}
          </Group>
        )
      }}
      // The app's wording, without the caption: a swipe bar is too narrow for it, so only the glyph
      // shows and the title rides along as the accessibility label.
      leadingSwipeActions={{ actions: [clipCommandButton(commands.copy, onCopy, false)] }}
      trailingSwipeActions={{
        actions: [
          clipCommandButton(commands.delete, onRemove, false),
          clipCommandButton(commands.favorite, moveFavorite, false)
        ]
      }}
    >
      {clipRowBody(clip)}
    </HStack>
  )
}
