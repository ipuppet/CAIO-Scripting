import { clipStore } from "../../domain/clips"
import type { ClipItem } from "../../domain/types"

/** Thumbnail if present, else the original; null when both files are gone. */
export function clipImagePreviewPath(clip: ClipItem): string | null {
  return clipStore.absolutePath(clip.thumbnailPath) ?? clipStore.absolutePath(clip.imagePath)
}

/**
 * The path an `Image` can render for this clip, or null to fall back to text:
 * a text clip has none, and neither does an image whose files are gone.
 */
export function clipImageSourcePath(clip: ClipItem): string | null {
  return clip.kind === "image" ? clipImagePreviewPath(clip) : null
}
