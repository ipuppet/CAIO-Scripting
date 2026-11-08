import { insetGroupedCornerRadius, insetGroupedRowPadX, insetGroupedRowPadY } from "../../lib/inset-grouped"

/** Card interior padding, shared by the card itself and its context-menu preview. */
export const actionCardPadding = { horizontal: insetGroupedRowPadX, vertical: insetGroupedRowPadY }

/** Container styling of one card. */
export const actionCardStyle = {
  alignment: "leading" as const,
  spacing: 0,
  padding: actionCardPadding,
  background: "secondarySystemGroupedBackground" as const,
  clipShape: { type: "rect" as const, cornerRadius: insetGroupedCornerRadius }
}
