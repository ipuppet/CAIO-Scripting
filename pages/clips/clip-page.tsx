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
  RoundedRectangle,
  Script,
  Section,
  Spacer,
  Text,
  useEffect,
  useObservable,
  useRef,
  useState,
  ZStack,
  type CommonViewProps
} from "scripting"
import { clipStore } from "../../domain/clips"
import { readPreferredCollection, rememberPreferredCollection } from "../../domain/collection-preference"
import type { ClipCollection, ClipItem } from "../../domain/types"
import type { Action } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { logger } from "../../lib/logger"
import { t } from "../../lib/i18n"
import { alertError } from "../../lib/errors"
import { onActionsChanged, onClipsChanged } from "../../lib/events"
import { showClipLimitNotice } from "./clip-notice"
import { ClipEditPage } from "./clip-edit-page"
import { clipContextMenu, clipDragSource, clipRowBody, clipSwipeActions } from "./clip-row"
import { clipActionMenu, copyClipRow, inlineClipActions } from "./clip-actions"

type ReorderMove = NonNullable<CommonViewProps["reorderContainer"]>["move"]
type ReorderDifference = Parameters<ReorderMove>[0]

/** Plain-text file extensions, used when a provider only exposes a file URL. */
const textFileExtensions = new Set([
  "txt",
  "text",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "xml",
  "yaml",
  "yml",
  "log",
  "ini",
  "conf",
  "toml"
])

function looksLikeTextFile(path: string): boolean {
  const name = path.split("/").pop() ?? ""
  const dot = name.lastIndexOf(".")
  return dot > 0 && textFileExtensions.has(name.slice(dot + 1).toLowerCase())
}

/**
 * Reads a dropped file as text. `trustedText` is true when the provider already
 * declared a text UTI, so the copy is text even if the temp name lost its extension.
 */
async function readTextPath(path: string, trustedText: boolean): Promise<string | null> {
  try {
    if (!(await FileManager.exists(path))) return null
    if (!trustedText && (!looksLikeTextFile(path) || (await FileManager.isBinaryFile(path)))) return null
    return await FileManager.readAsString(path, "utf8")
  } catch {
    return null
  }
}

/**
 * Starts every representation the provider offers right away: dropped payload
 * access is only granted during the synchronous `perform` scope, so falling
 * back after an await would come too late. Then resolves in preference order:
 * text file, inline text, link.
 */
function startDroppedText(provider: ItemProvider): Promise<string | null> {
  const filePath = provider.hasItemConforming("public.file-url")
    ? provider.loadFilePath("public.file-url")
    : null
  const text = provider.hasItemConforming("public.text") ? provider.loadText() : null
  const url = provider.hasItemConforming("public.url") ? provider.loadURL() : null
  const trustedText = provider.hasItemConforming("public.text")
  return (async () => {
    if (filePath) {
      const path = await filePath
      if (path) {
        const value = await readTextPath(path, trustedText)
        if (value !== null) return value
      }
    }
    if (text) {
      const value = await text
      if (value) return value
    }
    if (url) {
      const value = await url
      if (!value) return null
      if (!value.startsWith("file://")) return value
      return await readTextPath(decodeURIComponent(value.slice("file://".length)), false)
    }
    return null
  })()
}

/**
 * Shared clips session for phone NavigationStack and wide content/detail columns.
 * Preserves selection / ForEach move / swipe / drop / editMode gestures.
 */
export function useClipsSession(collection: ClipCollection) {
  const clips = useObservable<ClipItem[]>(() => [])
  const selection = useObservable<string[]>([])
  const composing = useObservable(false)
  const dropTarget = useObservable(false)
  const localDrag = useObservable(false)
  const externalDrag = useObservable(false)
  // Tracks a drag that started in this list: it reorders rows and must never
  // be handled as an imported clip. A ref survives the re-render the highlight
  // state triggers mid-session.
  const insideDrag = useRef(false)
  // The reorderContainer callback is the primary source of reorder moves, but
  // a local drag session also reports the dragged ids and proposed destination;
  // keep the latest one so a dropped drag still commits its order even if the
  // container callback is skipped.
  const localReorder = useRef<{
    sources: string[]
    destination: ReorderDifference["destination"]
  } | null>(null)
  // Where the system proposes to insert an external drop in the reorderable
  // list; `null` falls back to the top of the collection.
  const dropIndex = useRef<number | null>(null)
  // The clip menu lists the first Actions directly, so the session keeps them
  // current across an Action create/delete instead of loading them per row.
  const [actions, setActions] = useState<Action[]>([])

  const clearSelection = () => {
    selection.setValue([])
  }

  // Serializes reorder writes so rapid drags cannot overtake each other and
  // leave the stored order reflecting an older drop. `storedOrder` remembers
  // the order known to be in the database, so reloads (which also set `clips`)
  // never write back, while any user reorder does.
  const reorderQueue = useRef(Promise.resolve())
  const storedOrder = useRef("")
  const pendingOrder = useRef("")

  const reload = async () => {
    const items = await clipStore.list(collection, "")
    storedOrder.current = items.map(clip => clip.id).join("\n")
    pendingOrder.current = ""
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

  const persistOrder = (items: ClipItem[]) => {
    const ids = items.map(clip => clip.id)
    const key = ids.join("\n")
    if (key === storedOrder.current || key === pendingOrder.current) return
    pendingOrder.current = key
    reorderQueue.current = reorderQueue.current
      .then(() => clipStore.reorderCollection(collection, ids))
      .then(() => {
        storedOrder.current = key
        pendingOrder.current = ""
      })
      .catch(error => {
        pendingOrder.current = ""
        logger.warn("Unable to persist clip order", error)
      })
  }

  useEffect(() => {
    // Persist the full resulting order whenever the observable array changes
    // outside a reload. Compare the whole id list and pass the new value from
    // the callback, so edit-mode row moves (which update the Observable in place)
    // are captured too.
    const persist = (next: ClipItem[]) => persistOrder(Array.isArray(next) ? next : clips.value)
    clips.subscribe(persist)
    return () => clips.unsubscribe(persist)
  }, [collection])

  // The native reorder container may report row identifiers or short text
  // tokens depending on the drag source; resolve an incoming token back to a
  // clip by id first, then by text. An unresolved token is skipped instead of
  // aborting the whole move, so a single odd row cannot drop the reorder.
  const resolveClipId = (token: string): string | null => {
    const match = clips.value.find(clip => clip.id === token || (clip.text || clip.tag || "") === token)
    return match ? match.id : null
  }

  const moveClips = (sources: string[], destination: ReorderDifference["destination"]) => {
    if (sources.length === 0) return
    const current = clips.value
    const sourceIds = new Set(
      sources.map(resolveClipId).filter((id): id is string => id !== null)
    )
    if (sourceIds.size === 0) {
      void logger.warn("Unable to resolve reordered clips", sources)
      return
    }
    const moving = current.filter(clip => sourceIds.has(clip.id))
    if (moving.length === 0) return
    const remaining = current.filter(clip => !sourceIds.has(clip.id))
    let index = remaining.length
    if (destination.position === "before") {
      const targetId = resolveClipId(destination.itemID)
      const at = targetId === null ? -1 : remaining.findIndex(clip => clip.id === targetId)
      if (at >= 0) index = at
    }
    remaining.splice(index, 0, ...moving)
    // Persist before updating the UI; `persistOrder` records the key first so
    // the observable subscription above does not enqueue the same write twice.
    persistOrder(remaining)
    clips.setValue(remaining)
  }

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
    if (insideDrag.current) return false
    const insertAt = dropIndex.current
    let accepted = false
    // Loading must start while `perform` is still on the stack, so the loader
    // is invoked immediately when the item is accepted.
    const accept = (load: () => Promise<ClipItem | null>) => {
      accepted = true
      void load().then(async item => {
        if (item && insertAt !== null) await clipStore.move(item.id, collection, insertAt)
        await reload()
      })
    }
    for (const provider of items) {
      if (provider.canLoadUIImage()) {
        accept(async () => {
          const image = await provider.loadUIImage()
          return image ? await clipStore.addImage(image, collection) : null
        })
      } else if (
        provider.hasItemConforming("public.text") ||
        provider.hasItemConforming("public.file-url") ||
        provider.hasItemConforming("public.url")
      ) {
        accept(async () => {
          const value = await startDroppedText(provider)
          return value ? await clipStore.addText(value, collection) : null
        })
      }
    }
    return accepted
  }

  const handleDropSession = (session: DropSession) => {
    const active = session.phase === "entering" || session.phase === "active"
    // A local session may report `ended` just before `perform` runs, so it
    // stays flagged until an external session actually starts.
    if (session.isLocal) insideDrag.current = true
    else if (active) insideDrag.current = false
    if (session.isLocal) {
      if (session.reorderDestination && session.draggedItemIDs.length > 0) {
        localReorder.current = {
          sources: session.draggedItemIDs,
          destination: session.reorderDestination
        }
      }
      // A drag that left the list for another app ends as a copy; only an
      // in-place move is allowed to commit the pending reorder.
      if (!active && session.operation === "move" && localReorder.current) {
        const pending = localReorder.current
        localReorder.current = null
        moveClips(pending.sources, pending.destination)
      } else if (!active && session.operation !== "move") {
        localReorder.current = null
      }
    } else {
      localReorder.current = null
    }
    const local = active && session.isLocal
    if (localDrag.value !== local) localDrag.setValue(local)
    const external = active && !session.isLocal
    if (externalDrag.value !== external) externalDrag.setValue(external)
    if (external) {
      const destination = session.reorderDestination
      if (destination?.position === "before") {
        const targetId = resolveClipId(destination.itemID)
        const at = targetId === null ? -1 : clips.value.findIndex(clip => clip.id === targetId)
        dropIndex.current = at >= 0 ? at : clips.value.length
      } else if (destination) {
        dropIndex.current = clips.value.length
      }
    } else if (!session.isLocal) {
      dropIndex.current = null
    }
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
    // In-app drag reordering and cross-app text drag-out both attach a drag
    // gesture to the same rows. In the current Scripting bridge they cannot
    // share that gesture: a `reorderContainer`/`dragContainer` pair replaces
    // the row identifiers with the outbound payload (so reorder stops firing
    // once the payload is text), and a row `onDrag` next to `reorderable`
    // swallows the reorder drag as well. So the two jobs are separated:
    // - reorder: standard List edit-mode move (`EditButton`), whose reordering
    //   updates the Observable; the subscription above persists the new order;
    // - drag out: row `onDrag` with ItemProvider text (only outside edit mode,
    //   so it can never compete with the move handles);
    // - drag in: the outer ZStack drop target.
    // The List keeps no reorderContainer/dragContainer/onDropContent overrides.
    return (
      <ZStack
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        onDropContent={{
          types: ["public.text", "public.plain-text", "public.url", "public.file-url", "public.image"],
          isTarget: dropTarget,
          perform: drop
        }}
        onDropSessionUpdated={handleDropSession}
      >
        <EnvironmentValuesReader keys={["editMode"]}>
          {env => {
            const editing = env.editMode?.isEditing === true
            return (
              <List
                navigationTitle={collection === "favorite" ? t("favorite") : t("clips")}
                selection={selection}
                {...(wide ? { toolbarTitleDisplayMode: "inline" as const } : {})}
                refreshable={reload}
                overlay={
                  <Group>
                    {clips.value.length === 0 ? (
                      <ContentUnavailableView
                        title={t(collection === "favorite" ? "emptyFavorites" : "emptyClips")}
                        systemImage={emptyIcon}
                        description={t(collection === "favorite" ? "emptyFavoritesHint" : "emptyClipsHint")}
                        allowsHitTesting={false}
                      />
                    ) : null}
                    {(dropTarget.value || externalDrag.value) && !localDrag.value ? (
                      <RoundedRectangle
                        cornerRadius={16}
                        stroke={{ shapeStyle: "systemBlue", strokeStyle: { lineWidth: 3 } }}
                        padding={8}
                        allowsHitTesting={false}
                      />
                    ) : null}
                  </Group>
                }
                safeAreaInset={{
                  bottom: {
                    spacing: 0,
                    content: editActions
                  }
                }}
                toolbar={{
                  topBarTrailing: [
                    wide ? (
                      <Button key="add" title={t("add")} systemImage={Icon.add} disabled={editing} action={compose} />
                    ) : (
                      <NavigationLink
                        key="add"
                        disabled={editing}
                        destination={<ClipEditPage collection={collection} onSaved={reload} onLeave={clearSelection} />}
                      >
                        <Label title={t("add")} systemImage={Icon.add} />
                      </NavigationLink>
                    ),
                    <EditButton key="edit" />
                  ]
                }}
              >
                {showCollectionPicker ? (
                  <Section selectionDisabled>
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
                  </Section>
                ) : null}

                <ForEach
                  data={clips}
                  editActions="move"
                  builder={clip => {
                    const dragProps = editing
                      ? {}
                      : {
                          onDrag: clipDragSource(clip),
                          dragConfiguration: { allowMove: true, allowCopyOutsideApp: true }
                        }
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
                          {...dragProps}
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
                        {...dragProps}
                        leadingSwipeActions={swipe.leadingSwipeActions}
                        trailingSwipeActions={swipe.trailingSwipeActions}
                      >
                        {clipRowBody(clip)}
                      </NavigationLink>
                    )
                  }}
                />
              </List>
            )
          }}
        </EnvironmentValuesReader>
      </ZStack>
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
