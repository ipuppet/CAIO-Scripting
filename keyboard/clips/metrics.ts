/**
 * The numbers the keyboard layout and its height request share.
 *
 * The host lays the keyboard out at a fixed height, so the height floor has to predict the space
 * the bars take. Keeping the numbers next to the views that consume them means a padding change
 * cannot silently make the minimum height wrong.
 */

/** Root padding, the top bar, both VStack gaps and the key row: everything that is not clips. */
export const keyboardChromeHeight = 10 + 38 + 4 + 4 + 38 + 13

/** The data area's own margins and the rows' minimum shape. */
export const clipListMetrics = { inset: 8, gap: 6, minHeight: 56 } as const

/** The grid's margins and the spacing between its square cards. */
export const clipGridMetrics = { inset: 8, gap: 8 } as const

/** Root padding on both sides, leaving the width the grid cards can span. */
const keyboardHorizontalPadding = 4 * 2

/** Three full cards and half of the next stay visible across the keyboard. */
const gridVisibleCards = 3.5

/** The card size that makes those cards span the keyboard width, since cards are square. */
const gridFitCell =
  (Device.screen.width - keyboardHorizontalPadding - Math.floor(gridVisibleCards) * clipGridMetrics.gap) /
  gridVisibleCards

/**
 * The keyboard's floor: enough height for 3.5 grid cards across the screen. Because grid cards are
 * square, the width they cover sets the height the keyboard needs to show that many.
 */
export const keyboardMinHeight = Math.round(
  keyboardChromeHeight + clipGridMetrics.inset * 2 + gridFitCell
)
