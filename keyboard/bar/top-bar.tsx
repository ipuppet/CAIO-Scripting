import {
  HStack,
  Image,
  Picker,
  ScrollView,
  Spacer,
  Text,
  type DynamicShapeStyle,
  type KeywordsColor
} from "scripting"
import type { ClipCollection } from "../../domain/types"
import type { Action } from "../../domain/types/actions"
import type { CurrentClipboard } from "../data"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"

type KeyboardTopBarTabKey = "clips" | "favorite"

const keyboardTabs: readonly KeyboardTopBarTabKey[] = ["clips", "favorite"]

const tabIcons: Record<KeyboardTopBarTabKey, string> = {
  clips: "square.on.square",
  favorite: "star"
}

/** `Action.color` is free text, so anything outside the known system colours falls back to the neutral tint. */
function actionTint(color: string): KeywordsColor {
  const known: KeywordsColor[] = [
    "accentColor",
    "tintColor",
    "systemRed",
    "systemGreen",
    "systemBlue",
    "systemOrange",
    "systemYellow",
    "systemPink",
    "systemPurple",
    "systemTeal",
    "systemIndigo",
    "systemBrown",
    "systemMint",
    "systemCyan",
    "systemGray",
    "label",
    "secondaryLabel",
    "link"
  ]
  return known.find(value => value === color) ?? "label"
}

export interface KeyboardTopBarProps {
  /** The collection the tab strip shows as selected. */
  collection: ClipCollection
  /** The pasteboard's current payload, previewed after the collection tabs. */
  clipboard: CurrentClipboard
  /** Types the previewed text into the host; images stay on the pasteboard. */
  onInsertClipboard: () => void
  onSelectCollection: (collection: ClipCollection) => void
  /** The pinned actions, in catalog order; the panel shows the whole catalog instead. */
  actions: Action[]
  onRunAction: (action: Action) => void
  onToggleActionPanel: () => void
  onCaptureClipboard: () => void
  showingActions: boolean
}

function TabStrip(props: { activeTab: number; onSelectTab: (index: number) => void }) {
  return (
    <Picker
      label={<HStack />}
      pickerStyle="segmented"
      value={props.activeTab}
      onChanged={props.onSelectTab}
      frame={{ width: 82 }}
    >
      {keyboardTabs.map((key, index) => (
        <Image key={key} systemName={tabIcons[key]} tag={index} />
      ))}
    </Picker>
  )
}

/** Padding is vertical only: a horizontal one would push the leading glyph off the bar's edge. */
function IconButton(props: { systemName: string; tint: KeywordsColor | DynamicShapeStyle; onTap: () => void }) {
  const { systemName, tint, onTap } = props
  return <Image systemName={systemName} font="body" foregroundStyle={tint} contentShape="rect" onTapGesture={onTap} />
}

/**
 * One line of the pasteboard, the way an input method shows its candidate bar: whitespace
 * collapsed so it stays on one line, and the view clips the rest with an ellipsis.
 */
function clipboardPreview(clipboard: CurrentClipboard): string | null {
  if (clipboard.kind === "image") return t("image")
  if (clipboard.kind !== "text") return null
  // Cap the work before trimming/replacing: pasteboard text is unbounded and only the start
  // of it can ever be visible on one line.
  const head = clipboard.text.slice(0, 500).trim().replace(/\s+/g, " ")
  return head.slice(0, 200) || null
}

/**
 * Leading app icon and tabs, then the fixed controls on the trailing edge.
 * Only the preview and the pinned actions shrink; the three fixed buttons must never be pushed
 * off screen.
 */
export function KeyboardTopBar(props: KeyboardTopBarProps) {
  const { collection, onSelectCollection, actions, onRunAction } = props
  const { clipboard, onInsertClipboard, onToggleActionPanel, onCaptureClipboard, showingActions } = props
  // The keyboard has no Trash tab, and its type allows one; anything else shows as Clips.
  const activeTab = collection === "favorite" ? 1 : 0
  const preview = clipboardPreview(clipboard)

  const boltTint: KeywordsColor | DynamicShapeStyle = showingActions ? "accentColor" : "label"
  const actionTintFor = (action: Action): KeywordsColor | DynamicShapeStyle =>
    showingActions ? actionTint(action.color) : "label"

  return (
    <HStack spacing={16} alignment="center" padding={{ bottom: 6 }}>
      <HStack spacing={10} alignment="center">
        <IconButton systemName="app.badge" tint="label" onTap={() => CustomKeyboard.dismissToHome()} />
        <TabStrip activeTab={activeTab} onSelectTab={index => onSelectCollection(keyboardTabs[index])} />
      </HStack>
      {preview ? (
        <HStack
          spacing={6}
          alignment="center"
          frame={{ maxWidth: 160 }}
          padding={{ vertical: 8 }}
          contentShape="rect"
          onTapGesture={clipboard.kind === "text" ? onInsertClipboard : undefined}
        >
          <Image
            systemName={clipboard.kind === "image" ? "photo" : "doc.on.clipboard"}
            font="caption2"
            foregroundStyle="tertiaryLabel"
          />
          <Text font="caption" foregroundStyle="secondaryLabel" lineLimit={1} truncationMode="tail">
            {preview}
          </Text>
        </HStack>
      ) : null}
      <Spacer minLength={8} />
      {actions.length > 0 && (
        <ScrollView axes="horizontal" frame={{ maxWidth: "infinity" }}>
          <HStack spacing={16} alignment="center">
            {actions.map(action => (
              <IconButton
                key={action.id}
                systemName={action.icon}
                tint={actionTintFor(action)}
                onTap={() => onRunAction(action)}
              />
            ))}
          </HStack>
        </ScrollView>
      )}
      <HStack spacing={16} alignment="center">
        <IconButton systemName="square.and.arrow.down.on.square" tint="label" onTap={onCaptureClipboard} />
        <IconButton systemName={Icon.actionsCircle} tint={boltTint} onTap={onToggleActionPanel} />
        <IconButton systemName="keyboard.chevron.compact.down" tint="label" onTap={() => CustomKeyboard.dismiss()} />
      </HStack>
    </HStack>
  )
}
