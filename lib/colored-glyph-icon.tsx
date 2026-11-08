import { Image } from "scripting"
import { insetGroupedIconGlyph, insetGroupedIconPad, insetGroupedIconRadius } from "./inset-grouped"

/**
 * The iOS Settings-style colored glyph tile: an 18pt symbol on a 5pt pad, i.e. a
 * 28×28 rounded square. Action folders and Settings rows both lead with it, and
 * they must stay pixel-identical, so the geometry lives with the other
 * inset-grouped metrics instead of being re-typed per feature.
 */
export function ColoredGlyphIcon({ systemName, color }: { systemName: string; color: string }) {
  return (
    <Image
      systemName={systemName}
      foregroundStyle="white"
      frame={{ width: insetGroupedIconGlyph, height: insetGroupedIconGlyph }}
      padding={insetGroupedIconPad}
      background={color as any}
      clipShape={{ type: "rect", cornerRadius: insetGroupedIconRadius }}
    />
  )
}
