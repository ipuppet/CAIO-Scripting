import { Button, ContentUnavailableView, HStack, List, useEffect, useState } from "scripting"
import { clipStore } from "../../domain/clips"
import type { ClipItem } from "../../domain/types"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { onClipsChanged } from "../../lib/events"
import { clipRowBody } from "./clip-row"

/** Recycle bin secondary page — Settings → Clips → Trash. */
export function TrashPage() {
  const [clips, setClips] = useState<ClipItem[]>([])
  const reload = async () => setClips(await clipStore.list("trash", "", 200))
  useEffect(() => {
    void reload()
  }, [])
  useEffect(
    () =>
      onClipsChanged(() => {
        void reload()
      }),
    []
  )
  const restore = async (clip: ClipItem) => {
    await clipStore.move(clip.id, "clips", 0)
    await reload()
  }
  const purge = async (clip: ClipItem) => {
    await clipStore.remove(clip.id, true)
    await reload()
  }
  const emptyAll = async () => {
    if (clips.length === 0) return
    const accepted = await Dialog.confirm({ title: t("trash"), message: t("clearConfirm") })
    if (!accepted) return
    await clipStore.clear("trash")
    await reload()
  }

  return (
    <List
      navigationTitle={t("trash")}
      toolbarTitleDisplayMode="inline"
      toolbar={{
        topBarTrailing:
          clips.length > 0 ? (
            <Button
              title={t("clear")}
              role="destructive"
              action={() => {
                void emptyAll()
              }}
            />
          ) : undefined
      }}
      overlay={
        clips.length === 0 ? (
          <ContentUnavailableView title={t("emptyTrash")} systemImage={Icon.delete} description={t("emptyTrashHint")} />
        ) : undefined
      }
    >
      {clips.map(clip => (
        <HStack
          spacing={12}
          tag={clip.id}
          leadingSwipeActions={{
            actions: [
              <Button
                title={t("restore")}
                systemImage="arrow.uturn.backward"
                tint="systemBlue"
                action={() => {
                  void restore(clip)
                }}
              />
            ]
          }}
          trailingSwipeActions={{
            actions: [
              <Button
                title={t("deleteForever")}
                systemImage={Icon.delete}
                role="destructive"
                action={() => {
                  void purge(clip)
                }}
              />
            ]
          }}
        >
          {clipRowBody(clip)}
        </HStack>
      ))}
    </List>
  )
}
