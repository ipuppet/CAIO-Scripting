import type { ClipItem } from "../types"
import { keyboardMinHeight } from "../../keyboard/clips/metrics"
import { logger } from "../../lib/logger"
import type { ClipStore } from "./store"

/** Decoded image for a clip, or null when the row has no image or the file is gone. */
export function clipImage(store: ClipStore, clip: ClipItem): UIImage | null {
  const path = store.absolutePath(clip.imagePath)
  return path ? UIImage.fromFile(path) : null
}

/**
 * Copies a clip to the pasteboard: the image payload for image clips, the text
 * for text clips.
 *
 * Returns `false` when the clip could not be copied at all — currently only an
 * image clip whose file is gone. That case deliberately does **not** fall back
 * to `clip.text`: an image clip's text is empty (`addImage` inserts `""`), so a
 * fallback would silently put nothing useful on the pasteboard while reporting
 * success. Every host that copies (widget intent, clip list, custom keyboard)
 * therefore gets the same answer from the same call.
 */
export async function copyClip(store: ClipStore, clip: ClipItem): Promise<boolean> {
  if (clip.kind !== "image") {
    await Pasteboard.setString(clip.text)
    return true
  }
  const image = clipImage(store, clip)
  if (!image) return false
  await Pasteboard.setImage(image)
  return true
}

/**
 * Collects orphaned media files and reports how many were removed. A failed
 * sweep is logged and reported as zero so housekeeping never fails a launch.
 */
export async function collectOrphanedFilesQuietly(store: ClipStore, minimumAgeMs?: number): Promise<number> {
  try {
    return await store.collectOrphanedFiles(minimumAgeMs)
  } catch (error) {
    await logger.warn("Unable to collect orphaned CAIO clip files", error)
    return 0
  }
}

/** Accepted integer range for a numeric preference. */
export interface NumericSettingLimits {
  minimum: number
  maximum: number
}

/**
 * Parses a number typed into a settings prompt. Returns null for a cancelled
 * prompt, an empty field, or a value outside the accepted range.
 */
export function parseSettingNumber(value: string | null, limits: NumericSettingLimits): number | null {
  if (value === null || value.trim() === "") return null
  const number = Number(value)
  if (!Number.isFinite(number) || number < limits.minimum || number > limits.maximum) return null
  return Math.floor(number)
}

type NumericSettingKey =
  | "maxRecentClips"
  | "trashRetentionDays"
  | "maxImageDimension"
  | "maxTextLength"
  | "keyboardFontSize"
  | "keyboardHeight"

/** Numeric preferences edited through an "enter a number" prompt, with their accepted range. */
export const numericSettingLimits: Record<NumericSettingKey, NumericSettingLimits> = {
  maxRecentClips: { minimum: 10, maximum: 100000 },
  trashRetentionDays: { minimum: 0, maximum: 3650 },
  maxImageDimension: { minimum: 256, maximum: 8192 },
  maxTextLength: { minimum: 1, maximum: 1000000 },
  keyboardFontSize: { minimum: 10, maximum: 30 },
  keyboardHeight: { minimum: keyboardMinHeight, maximum: 420 }
}
