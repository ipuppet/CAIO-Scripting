import { HStack, Image, Spacer, Text, VStack } from "scripting"
import { actionMenuItems, actionQuickControls, type ActionMenuHandlers } from "./action-menu"
import { ColoredGlyphIcon } from "../../lib/colored-glyph-icon"
import { actionCardPadding, actionCardStyle } from "./action-card-style"
import { insetGroupedCornerRadius } from "../../lib/inset-grouped"

type ActionCardProps = ActionMenuHandlers & { itemKey?: string; onPick?: () => void }

/** Drops the card-only props so the shared menus receive exactly the handler set. */
function toMenuHandlers(props: ActionCardProps): ActionMenuHandlers {
  const { itemKey, onPick, ...handlers } = props
  void itemKey
  void onPick
  return handlers
}

/**
 * Shortcuts-style card: tap → edit source; long-press drag → reorder (owned by
 * the parent's reorder container); context/ellipsis menus.
 *
 * The clip picker embeds this very card, where Edit has no place: a tap on a
 * clip's card is the pick. `onPick` switches the tap target for that host only.
 */
export function ActionCard(props: ActionMenuHandlers & { itemKey?: string; onPick?: () => void }) {
  const { action, onEditSource, itemKey, onPick } = props
  // `onPick` is a host concern, not a menu item, so the menus get the handlers only.
  const menuProps = toMenuHandlers(props)
  const preview = (
    <VStack
      alignment="leading"
      spacing={8}
      padding={actionCardPadding}
      frame={{ width: 200, minHeight: 88 }}
      background="secondarySystemGroupedBackground"
      clipShape={{ type: "rect", cornerRadius: insetGroupedCornerRadius }}
    >
      <HStack spacing={8}>
        <ColoredGlyphIcon systemName={action.icon} color={action.color} />
        <Spacer />
        {action.pinned ? (
          <Image systemName="pin.fill" foregroundStyle="secondaryLabel" frame={{ width: 12, height: 12 }} />
        ) : null}
      </HStack>
      <Text font="subheadline" lineLimit={2}>
        {action.name}
      </Text>
    </VStack>
  )

  return (
    <VStack
      key={itemKey}
      {...actionCardStyle}
      frame={{ maxWidth: "infinity", minHeight: 100, maxHeight: "infinity" }}
      onTapGesture={onPick ?? onEditSource}
      contextMenu={{
        preview,
        menuItems: actionMenuItems(menuProps)
      }}
    >
      <HStack spacing={4} alignment="center">
        <ColoredGlyphIcon systemName={action.icon} color={action.color} />
        <Spacer />
        {action.pinned ? (
          <Image systemName="pin.fill" foregroundStyle="secondaryLabel" frame={{ width: 12, height: 12 }} />
        ) : null}
        {actionQuickControls(menuProps)}
      </HStack>
      <Spacer />
      <Text font="subheadline" lineLimit={2}>
        {action.name}
      </Text>
    </VStack>
  )
}
