import {
  Button,
  Group,
  HStack,
  Image,
  Section,
  Spacer,
  Text,
  VStack,
  type ButtonRole,
  type CommonViewProps,
  type KeywordsColor,
  type VirtualNode
} from "scripting"
import { clipImage, clipStore } from "../../domain/clips"
import type { ClipCollection, ClipItem } from "../../domain/types"
import type { Action } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { clipDisplayTitle } from "../../lib/clip-display"
import { copyClipRow, inlineActionCount, type ClipActionMenuHandlers } from "./clip-actions"

/**
 * Renders a clip row's content: thumbnail or glyph, title, and tag, without any
 * container. Callers wrap it in theirs — a plain row in the clips and search
 * lists, a card in the keyboard — so the inner layout lives in one place.
 */
export function clipRowBody(clip: ClipItem, options: { titleLineLimit?: number } = {}): VirtualNode {
  const { titleLineLimit = 2 } = options
  const thumbnailPath = clipStore.absolutePath(clip.thumbnailPath)
  return (
    <>
      {clip.kind === "image" ? (
        thumbnailPath ? (
          <Image
            filePath={thumbnailPath}
            frame={{ width: 48, height: 48 }}
            clipShape={{ type: "rect", cornerRadius: 8 }}
          />
        ) : (
          // A record whose files are gone keeps the image glyph rather than reading as text.
          <Image systemName="photo" foregroundStyle="secondaryLabel" frame={{ width: 30 }} />
        )
      ) : (
        <Image systemName="doc.text" foregroundStyle="secondaryLabel" frame={{ width: 30 }} />
      )}
      <VStack alignment="leading" spacing={3}>
        <Text lineLimit={titleLineLimit}>{clipDisplayTitle(clip)}</Text>
        {clip.tag ? (
          <Text font="caption" foregroundStyle="secondaryLabel">
            #{clip.tag}
          </Text>
        ) : null}
      </VStack>
      <Spacer />
    </>
  )
}

/** Drag preview: the row's own body, so the lifted card always shows the clip. */
function clipDragPreview(clip: ClipItem): VirtualNode {
  return (
    <HStack
      spacing={10}
      padding={{ horizontal: 14, vertical: 10 }}
      frame={{ width: 280 }}
      background="systemBackground"
      clipShape={{ type: "rect", cornerRadius: 12 }}
    >
      {clipRowBody(clip, { titleLineLimit: 1 })}
    </HStack>
  )
}

/**
 * Makes a clip row a drag source for other apps. Text clips offer their text;
 * image clips offer the full-resolution image (loaded lazily, only once a drag
 * actually starts). An image whose file is gone falls back to the clip's tag so
 * the drag still carries something rather than throwing.
 */
export function clipDragSource(clip: ClipItem): CommonViewProps["onDrag"] {
  return {
    data: () => {
      if (clip.kind === "image") {
        const image = clipImage(clipStore, clip)
        if (image) return ItemProvider.fromUIImage(image)
      }
      return ItemProvider.fromText(clip.text || clip.tag || "")
    },
    preview: clipDragPreview(clip)
  }
}

/** One clip command, worded and drawn the way the app words it. */
export interface ClipRowCommand {
  title: string
  systemImage: string
  tint?: KeywordsColor
  role?: ButtonRole
}

/**
 * The commands a row offers. The swipe names what it does to the row ("favorite") while the menu
 * spells out the destination ("move to favorite"), and both wordings stay here so that every list
 * that offers them — the app's and the keyboard's — reads the same.
 */
export function clipRowCommands(collection: ClipCollection): {
  copy: ClipRowCommand
  delete: ClipRowCommand
  favorite: ClipRowCommand
  moveFavorite: ClipRowCommand
} {
  const favorite = collection === "favorite"
  return {
    copy: { title: t("copy"), systemImage: Icon.copy, tint: "systemBlue" },
    delete: { title: t("delete"), systemImage: Icon.delete, role: "destructive" },
    favorite: favorite
      ? { title: t("moveToClips"), systemImage: Icon.unfavorite, tint: "systemOrange" }
      : { title: t("favorite"), systemImage: Icon.favorite, tint: "systemOrange" },
    moveFavorite: favorite
      ? { title: t("moveToClips"), systemImage: "doc.on.clipboard" }
      : { title: t("moveToFavorite"), systemImage: Icon.favorite }
  }
}

/**
 * Renders one command. `labels: false` keeps the glyph alone for bars too narrow for a caption, and
 * carries the wording as the accessibility label so the text is never lost.
 */
export function clipCommandButton(command: ClipRowCommand, action: () => void, labels = true): VirtualNode {
  if (!labels) {
    return (
      <Button tint={command.tint} role={command.role} accessibilityLabel={command.title} action={action}>
        <Image systemName={command.systemImage} />
      </Button>
    )
  }
  return (
    <Button
      title={command.title}
      systemImage={command.systemImage}
      tint={command.tint}
      role={command.role}
      action={action}
    />
  )
}

/** The app's Delete row, reused by the keyboard's menu so both offer the same command. */
export function clipDeleteButton(onDelete: () => void): VirtualNode {
  return clipCommandButton(clipRowCommands("clips").delete, onDelete)
}

/** Leading: Copy. Trailing: Delete, then Favorite/Unfavorite. */
export function clipSwipeActions(options: {
  clip: ClipItem
  collection: ClipCollection
  onCopy: (clip: ClipItem) => Promise<void>
  onReload: () => Promise<void>
}) {
  const { clip, collection, onCopy, onReload: reload } = options
  const commands = clipRowCommands(collection)
  return {
    leadingSwipeActions: {
      actions: [clipCommandButton(commands.copy, () => void onCopy(clip))]
    },
    trailingSwipeActions: {
      actions: [
        clipCommandButton(commands.delete, () => void clipStore.remove(clip.id, false).then(reload)),
        clipCommandButton(
          commands.favorite,
          () => void clipStore.move(clip.id, collection === "favorite" ? "clips" : "favorite", 0).then(reload)
        )
      ]
    }
  }
}

/**
 * Long-press menu for one clip. The clip commands come first and the Action
 * entry sits at the bottom: the first {@link inlineActionCount} Actions run
 * straight from the menu, "All Actions" offers the rest, and Delete — the
 * destructive escape hatch — stays last.
 */
export function clipContextMenu(options: {
  clip: ClipItem
  collection: ClipCollection
  /** The Actions listed directly in the menu, in catalog order. */
  actions: Action[]
  actionMenu: ClipActionMenuHandlers
  onReload: () => Promise<void>
  onCopy?: (clip: ClipItem) => Promise<void>
}) {
  const { clip, collection, actions, actionMenu, onReload: reload, onCopy = copyClipRow } = options
  const title = clipDisplayTitle(clip)
  const copy = () => onCopy(clip)

  const share = async () => {
    if (clip.kind === "image") {
      const path = clipStore.absolutePath(clip.imagePath)
      if (path) await ShareSheet.present([path])
    } else await ShareSheet.present([clip.text])
  }

  const editTag = async () => {
    const value = await Dialog.prompt({ title: t("tag"), defaultValue: clip.tag ?? "" })
    if (value !== null) await clipStore.update(clip.id, { tag: value.trim() || null })
    await reload()
  }

  const remove = async () => {
    await clipStore.remove(clip.id, false)
    await reload()
  }

  return {
    preview: (
      <VStack alignment="leading" spacing={6} padding frame={{ width: 280 }}>
        <Text font="headline" lineLimit={4}>
          {title}
        </Text>
        {clip.tag ? (
          <Text font="caption" foregroundStyle="secondaryLabel">
            #{clip.tag}
          </Text>
        ) : null}
      </VStack>
    ),
    menuItems: (
      <Group>
        <Section>
          <Button
            title={t("copy")}
            systemImage={Icon.copy}
            action={() => {
              void copy()
            }}
          />
          <Button
            title={t("share")}
            systemImage={Icon.share}
            action={() => {
              void share()
            }}
          />
          <Button
            title={t("tag")}
            systemImage={Icon.tag}
            action={() => {
              void editTag()
            }}
          />
        </Section>
        <Section>
          {actions.map(action => (
            <Button
              title={action.name}
              systemImage={action.icon}
              action={() => {
                actionMenu.onRunAction(action)
              }}
            />
          ))}
          <Button title={t("allActions")} systemImage={Icon.actions} action={actionMenu.onPickAction} />
        </Section>
        <Section>
          {clipCommandButton(
            clipRowCommands(collection).moveFavorite,
            () => void clipStore.move(clip.id, collection === "favorite" ? "clips" : "favorite", 0).then(reload)
          )}
        </Section>
        <Section>
          <Button
            title={t("delete")}
            systemImage={Icon.delete}
            role="destructive"
            action={() => {
              void remove()
            }}
          />
        </Section>
      </Group>
    )
  }
}
