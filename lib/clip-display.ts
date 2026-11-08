import { t } from "./i18n"

/** The minimum every row needs to be titled; kept structural so `lib/` stays above `domain/`. */
interface DisplayableClip {
  kind: "text" | "image"
  text: string
  tag: string | null
}

/** Human-readable title for list rows and context-menu previews — never a raw UUID. */
export function clipDisplayTitle(clip: DisplayableClip): string {
  if (clip.kind === "image") return clip.tag?.trim() || t("image")
  const text = clip.text.trim().replace(/\s+/g, " ")
  if (!text) return clip.tag?.trim() || t("empty")
  return text.length > 48 ? `${text.slice(0, 48)}…` : text
}
