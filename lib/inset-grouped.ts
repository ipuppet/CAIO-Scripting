/**
 * iOS 26 inset-grouped List/Form metrics (Settings / UIKit-measured).
 *
 * Sources: Apple Adopting Liquid Glass; applecn layout/list (UIKit 2026-09-06);
 * StackOverflow iOS26DefaultCornerRadius=26; designfornative iOS 26 list titles;
 * CAIO Settings `SettingIcon` (matches system Settings glyph tiles).
 */

/** Section / card horizontal inset from screen edge (≥414pt width). */
export const insetGroupedMargin = 20

/** List cell content insets: vertical × horizontal. */
export const insetGroupedRowPadY = 15
export const insetGroupedRowPadX = 16

/** Section container / cell corner radius. */
export const insetGroupedCornerRadius = 26

/** Gap between sections (applecn inset-grouped `gap-9`). */
export const insetGroupedSectionGap = 36

/** Header → first row/card (`mb-2`). */
export const insetGroupedHeaderToContent = 8

/** List top/bottom content padding (`py-4`). */
export const insetGroupedListPadY = 16

/**
 * Settings-style colored glyph tile (matches `SettingIcon`):
 * 18pt symbol + 5pt pad → 28×28, cornerRadius 6.
 */
export const insetGroupedIconGlyph = 18
export const insetGroupedIconPad = 5
export const insetGroupedIconRadius = 6

/** Inter-item gap in a multi-column card grid (matches row horizontal pad rhythm). */
export const insetGroupedCardGap = 16
