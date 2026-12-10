/**
 * The numbers the keyboard layout and its height request share.
 *
 * The host lays the keyboard out at a fixed height, so auto height has to predict the space the
 * bars take. Keeping the prediction next to the views that consume it means a padding change
 * cannot silently make the requested height wrong.
 */

import type { CAIOSettings } from "../../domain/settings"

/** Root padding, the top bar, both VStack gaps and the key row: everything that is not clips. */
export const keyboardChromeHeight = 10 + 38 + 4 + 4 + 38 + 13

/** The data area's own margins and the rows' minimum shape. */
export const clipListMetrics = { inset: 8, gap: 6, minHeight: 56 } as const

/**
 * The grid's top/bottom margin and the text budget its square cells need. Grid height is not a
 * function of how many clips there are: all clips sit in one horizontal row, so the card's own
 * text -- three lines plus a tag -- sets the height.
 */
export const clipGridMetrics = {
  inset: 8,
  minCell: 120,
  maxCell: 160,
  lineCount: 3,
  textPadding: 10,
  tagHeight: 18
} as const

/**
 * The height the keyboard wants for the current content, capped by the user's maximum.
 *
 * A list fits at most five rows; more than that scrolls. The grid has one row, so its target is
 * the card size that fits the configured text size, rather than a count of cards.
 */
export function autoKeyboardHeight(settings: CAIOSettings, clipCount: number, grid: boolean): number {
  // With nothing to show, both modes only need the host's minimum height.
  if (clipCount === 0) return 216
  let content: number
  if (grid) {
    // Grid cards are square, so the area's height is the card's height. Budget the three text
    // lines and the tag the grid renders; `minCell` keeps the cards from looking cramped.
    const textCard =
      clipGridMetrics.textPadding * 2 +
      settings.keyboardFontSize * 1.25 * clipGridMetrics.lineCount +
      2 +
      clipGridMetrics.tagHeight
    const cell = Math.min(Math.max(textCard, clipGridMetrics.minCell), clipGridMetrics.maxCell)
    content = cell + clipGridMetrics.inset * 2
  } else {
    const rows = Math.min(Math.max(clipCount, 1), 5)
    content = rows * clipListMetrics.minHeight + (rows - 1) * clipListMetrics.gap + clipListMetrics.inset * 2
  }
  const requested = Math.round(keyboardChromeHeight + content)
  // 360 is the host's recommended ceiling; taller requests may be ignored rather than applied.
  return Math.max(216, Math.min(settings.keyboardHeight, 360, requested))
}
