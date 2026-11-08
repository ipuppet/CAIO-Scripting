import { clipStore } from "../../domain/clips"
import { t } from "../../lib/i18n"

/**
 * Surfaces the pending "saved clip cap reached" notice once, if any host queued
 * one. Lives in the clips feature rather than `lib/` because it reads the store
 * and presents UI; `lib/` stays free of domain and view dependencies.
 */
export async function showClipLimitNotice(): Promise<void> {
  const notice = clipStore.takeCapacityNotice()
  if (!notice) return
  await Dialog.alert({
    title: t("clipLimitReached"),
    message: `${notice.count} / ${notice.maximum}\n${t("clipLimitReachedMessage")}`
  })
}
