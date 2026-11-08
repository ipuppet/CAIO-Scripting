/** Grid mode: horizontally scrolling square cells sized to the data area's height. */

import { Group, HStack, Image, ScrollView, Spacer, Text, VStack, type VirtualNode } from "scripting"
import type { ClipItem } from "../../domain/types"
import { getSettings } from "../../domain/settings"
import { t } from "../../lib/i18n"
import { clipDeleteButton } from "../../pages/clips/clip-row"
import { clipImageSourcePath } from "./clip-image"

/** Tag line uses the semantic caption size, not a fixed pt, so it tracks Dynamic Type. */
const tagFont = "caption" as const

export function KeyboardClipGrid(props: {
  clips: ClipItem[]
  /** The space between the bars, measured by whoever places the grid. */
  height: number
  onInsert: (clip: ClipItem) => void
  onDelete: (clip: ClipItem) => void
}): VirtualNode {
  const { clips, height, onInsert, onDelete } = props
  const { keyboardFontSize: fontSize } = getSettings()
  const cellSize = Math.max(height - 16, 8)

  const cell = (clip: ClipItem, content: VirtualNode) => (
    <VStack
      key={clip.id}
      spacing={0}
      frame={{ width: cellSize, height: cellSize }}
      background={{ light: "rgba(242,242,247,0.98)" as const, dark: "rgba(28,28,30,0.98)" as const }}
      // Same corner radius as the list card, so switching modes keeps one material.
      clipShape={{ type: "rect", cornerRadius: 12 }}
      contentShape={{ type: "rect", cornerRadius: 12 }}
      onTapGesture={() => onInsert(clip)}
      contextMenu={{
        menuItems: <Group>{clipDeleteButton(() => onDelete(clip))}</Group>
      }}
    >
      {content}
    </VStack>
  )

  const textCell = (clip: ClipItem, text: string) => (
    <VStack alignment="leading" spacing={2} padding={10} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <Text font={fontSize} lineLimit={3} multilineTextAlignment="leading">
        {text}
      </Text>
      {clip.tag ? <Spacer minLength={0} /> : null}
      {clip.tag ? (
        <Text font={tagFont} foregroundStyle="secondaryLabel" lineLimit={1} multilineTextAlignment="leading">
          {clip.tag}
        </Text>
      ) : null}
    </VStack>
  )

  const imageCell = (clip: ClipItem) => {
    const path = clipImageSourcePath(clip)
    // `Image` rejects a null filePath, so a missing file degrades to the "image" text cell.
    if (!path) return textCell(clip, t("image"))
    return (
      <HStack spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <Image filePath={path} scaleToFill clipped frame={{ width: cellSize, height: cellSize }} />
      </HStack>
    )
  }

  return (
    <ScrollView axes="horizontal">
      <HStack spacing={8}>
        {clips.map(clip => cell(clip, clip.kind === "image" ? imageCell(clip) : textCell(clip, clip.text)))}
      </HStack>
    </ScrollView>
  )
}
