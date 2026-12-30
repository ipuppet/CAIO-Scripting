import {
  Button,
  ContentUnavailableView,
  EditButton,
  EnvironmentValuesReader,
  ForEach,
  Group,
  HStack,
  Label,
  List,
  NavigationLink,
  NavigationStack,
  Picker,
  Script,
  Section,
  Spacer,
  Text,
  useEffect,
  useObservable,
  useState
} from "scripting"
import { clipStore } from "../../domain/clips"
import { readPreferredCollection, rememberPreferredCollection } from "../../domain/collection-preference"
import type { ClipCollection, ClipItem } from "../../domain/types"
import type { Action } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { alertError } from "../../lib/errors"
import { onActionsChanged, onClipsChanged } from "../../lib/events"
import { showClipLimitNotice } from "./clip-notice"
import { ClipEditPage } from "./clip-edit-page"
import { clipContextMenu, clipRowBody, clipSwipeActions } from "./clip-row"
import { clipActionMenu, copyClipRow, inlineClipActions } from "./clip-actions"

/** The single id whose removal makes `before` and `after` identical, with its new index. */
function movedClip(before: string[], after: string[]): { id: string; to: number } | null {
  if (before.length !== after.length) return null
  const start = before.findIndex((id, index) => id !== after[index])
  if (start < 0) return null
  for (const id of [before[start], after[start]]) {
    const without = (ids: string[]) => ids.filter(other => other !== id).join("\n")
    if (without(before) === without(after)) return { id, to: after.indexOf(id) }
  }
  return null
}

/**
 * Shared clips session for phone NavigationStack and wide content/detail columns.
 * Preserves selection / ForEach move / swipe / drop / editMode gestures.
 */
export function useClipsSession(collection: ClipCollection) {
  const clips = useObservable<ClipItem[]>(() => [])
  const selection = useObservable<string[]>([])
  const composing = useObservable(false)
  // The clip menu lists the first Actions directly, so the session keeps them
  // current across an Action create/delete instead of loading them per row.
  const [actions, setActions] = useState<Action[]>([])

  const clearSelection = () => {
    selection.setValue([])
  }

  const reload = async () => {
    const items = await clipStore.list(collection, "")
    if (collection === "clips") await showClipLimitNotice()
    clips.setValue(items)
  }

  const reloadActions = async () => setActions(await inlineClipActions())

  const copy = async (clip: ClipItem) => {
    // An image clip whose file is gone resolves to false; surface that instead of
    // silently doing nothing.
    if (!(await copyClipRow(clip))) {
      await alertError(t("copyFailed"), new Error(t("imageUnavailable")))
    }
  }

  useEffect(() => {
    clearSelection()
    composing.setValue(false)
    void reload()
    void reloadActions()
  }, [collection])
  useEffect(
    () =>
      onClipsChanged(() => {
        void reload()
      }),
    [collection]
  )
  useEffect(
    () =>
      onActionsChanged(() => {
        void reloadActions()
      }),
    []
  )

  useEffect(() => {
    const persist = (next: ClipItem[], previous: ClipItem[]) => {
      const moved = movedClip(
        previous.map(clip => clip.id),
        next.map(clip => clip.id)
      )
      if (moved) void clipStore.move(moved.id, collection, moved.to)
    }
    clips.subscribe(persist)
    return () => clips.unsubscribe(persist)
  }, [collection])

  const moveSelected = async (target: ClipCollection) => {
    const ids = [...selection.value]
    for (const id of ids) await clipStore.move(id, target, 0)
    selection.setValue([])
    await reload()
  }

  const removeSelected = async () => {
    const ids = [...selection.value]
    for (const id of ids) await clipStore.remove(id, false)
    selection.setValue([])
    await reload()
  }

  const drop = (items: ItemProvider[]): boolean => {
    let accepted = false
    for (const provider of items) {
      if (provider.canLoadUIImage()) {
        accepted = true
        void provider.loadUIImage().then(async image => {
          if (image) await clipStore.addImage(image, collection)
          await reload()
        })
      } else if (provider.hasItemConforming("public.text")) {
        accepted = true
        void provider.loadText().then(async value => {
          if (value) await clipStore.addText(value, collection)
          await reload()
        })
      }
    }
    return accepted
  }

  const select = (clip: ClipItem) => {
    composing.setValue(false)
    selection.setValue([clip.id])
  }

  const compose = () => {
    selection.setValue([])
    composing.setValue(true)
  }

  const content = (opts: {
    wide: boolean
    showCollectionPicker: boolean
    onCollectionChange?: (value: ClipCollection) => void
  }) => {
    const { wide, showCollectionPicker, onCollectionChange } = opts
    const emptyIcon = collection === "favorite" ? "star" : "doc.on.clipboard"
    // Edit actions live in the list's own bottom inset rather than the toolbar's bottom bar:
    // the compact tab bar sits over that bar, while an inset is part of the list and clears it.
    // The same inset works in the wide split view, so both layouts share one code path.
    const editActions = (
      <EnvironmentValuesReader keys={["editMode"]}>
        {env => {
          if (env.editMode?.isEditing !== true || selection.value.length === 0) return <Group />
          return (
            <HStack
              frame={{ maxWidth: "infinity" }}
              padding={{ horizontal: 16, vertical: 8 }}
              background="barMaterial"
            >
              <Button
                title={collection === "favorite" ? t("moveToClips") : t("moveToFavorite")}
                action={() => {
                  void moveSelected(collection === "favorite" ? "clips" : "favorite")
                }}
              />
              <Spacer />
              <Button
                title={t("delete")}
                role="destructive"
                action={() => {
                  void removeSelected()
                }}
              />
            </HStack>
          )
        }}
      </EnvironmentValuesReader>
    )
    return (
      <List
        navigationTitle={collection === "favorite" ? t("favorite") : t("clips")}
        selection={selection}
        {...(wide ? { toolbarTitleDisplayMode: "inline" as const } : {})}
        refreshable={reload}
        onDropContent={{
          types: ["public.text", "public.image"],
          isTarget: { value: false, onChanged: () => {} },
          perform: drop
        }}
        overlay={
          clips.value.length === 0 ? (
            <ContentUnavailableView
              title={t(collection === "favorite" ? "emptyFavorites" : "emptyClips")}
              systemImage={emptyIcon}
              description={t(collection === "favorite" ? "emptyFavoritesHint" : "emptyClipsHint")}
            />
          ) : undefined
        }
        safeAreaInset={{
          bottom: {
            spacing: 0,
            content: editActions
          }
        }}
        toolbar={{
          topBarTrailing: [
            <EnvironmentValuesReader key="add" keys={["editMode"]}>
              {env => {
                const editing = env.editMode?.isEditing === true
                return wide ? (
                  <Button title={t("add")} systemImage={Icon.add} disabled={editing} action={compose} />
                ) : (
                  <NavigationLink
                    disabled={editing}
                    destination={<ClipEditPage collection={collection} onSaved={reload} onLeave={clearSelection} />}
                  >
                    <Label title={t("add")} systemImage={Icon.add} />
                  </NavigationLink>
                )
              }}
            </EnvironmentValuesReader>,
            <EditButton key="edit" />
          ]
        }}
      >
        {showCollectionPicker ? (
          <Section selectionDisabled>
            <EnvironmentValuesReader keys={["editMode"]}>
              {env => {
                const editing = env.editMode?.isEditing === true
                return (
                  <Picker
                    title={t("clips")}
                    value={collection}
                    disabled={editing}
                    onChanged={(value: string) => {
                      clearSelection()
                      onCollectionChange?.(value as ClipCollection)
                    }}
                    pickerStyle="segmented"
                  >
                    <Text tag="clips">{t("clips")}</Text>
                    <Text tag="favorite">{t("favorite")}</Text>
                  </Picker>
                )
              }}
            </EnvironmentValuesReader>
          </Section>
        ) : null}

        <ForEach
          data={clips}
          editActions="move"
          builder={clip => (
            <EnvironmentValuesReader keys={["editMode"]}>
              {env => {
                const editing = env.editMode?.isEditing === true
                const swipe = clipSwipeActions({
                  clip,
                  collection,
                  onCopy: copy,
                  onReload: reload
                })
                const contextMenu = editing
                  ? undefined
                  : clipContextMenu({
                      clip,
                      collection,
                      actions,
                      actionMenu: clipActionMenu({ clip, onReload: reload }),
                      onReload: reload,
                      onCopy: copy
                    })
                if (wide)
                  return (
                    <HStack
                      key={clip.id}
                      contentShape="rect"
                      onTapGesture={editing ? undefined : () => select(clip)}
                      contextMenu={contextMenu}
                      leadingSwipeActions={swipe.leadingSwipeActions}
                      trailingSwipeActions={swipe.trailingSwipeActions}
                    >
                      {clipRowBody(clip)}
                    </HStack>
                  )
                return (
                  <NavigationLink
                    key={clip.id}
                    destination={
                      <ClipEditPage clip={clip} collection={collection} onSaved={reload} onLeave={clearSelection} />
                    }
                    contextMenu={contextMenu}
                    leadingSwipeActions={swipe.leadingSwipeActions}
                    trailingSwipeActions={swipe.trailingSwipeActions}
                  >
                    {clipRowBody(clip)}
                  </NavigationLink>
                )
              }}
            </EnvironmentValuesReader>
          )}
        />
      </List>
    )
  }

  const detail = () => {
    const id = selection.value.length === 1 ? selection.value[0] : null
    const clip = id ? clips.value.find(item => item.id === id) : undefined
    if (clip)
      return <ClipEditPage key={clip.id} clip={clip} collection={collection} onSaved={reload} onDone={clearSelection} />
    if (composing.value)
      return (
        <ClipEditPage key="new" collection={collection} onSaved={reload} onDone={() => composing.setValue(false)} />
      )
    return (
      <ContentUnavailableView
        title={collection === "favorite" ? t("favorite") : t("clips")}
        systemImage={collection === "favorite" ? "star" : "doc.on.clipboard"}
      />
    )
  }

  return { content, detail, clearSelection }
}

/**
 * Phone: NavigationStack with NavigationLink rows + collection picker.
 */
export function ClipsPage() {
  const [collection, setCollection] = useState<ClipCollection>(() => readPreferredCollection())
  const session = useClipsSession(collection)
  // The keyboard can switch the shared tab while this app is minimized; pick that up on return.
  useEffect(() => {
    return Script.onResume(() => {
      const preferred = readPreferredCollection()
      setCollection(current => (current === preferred ? current : preferred))
    })
  }, [])
  return (
    <NavigationStack>
      {session.content({
        wide: false,
        showCollectionPicker: true,
        onCollectionChange: next => {
          setCollection(next)
          rememberPreferredCollection(next)
        }
      })}
    </NavigationStack>
  )
}
