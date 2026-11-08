import { readStored, writeStored } from "../lib/persistent"

export interface CAIOSettings {
  autoSave: boolean
  maxTextLength: number
  maxRecentClips: number
  autoDeleteOldClips: boolean
  trashRetentionDays: number
  maxImageDimension: number
  keyboardHeight: number
  keyboardGrid: boolean
  haptics: boolean
  keyboardFontSize: number
  widgetSmallTap: "add" | "clips" | "actions"
}

const key = "caio.settings.v1"

const defaultSettings: CAIOSettings = {
  autoSave: true,
  maxTextLength: 100000,
  maxRecentClips: 500,
  autoDeleteOldClips: true,
  trashRetentionDays: 30,
  maxImageDimension: 2048,
  keyboardHeight: 260,
  keyboardGrid: false,
  haptics: true,
  keyboardFontSize: 16,
  widgetSmallTap: "clips"
}

function integer(value: unknown, fallback: number, minimum: number, maximum: number): number {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(maximum, Math.max(minimum, Math.floor(number)))
}

/** Coerces persisted or imported settings into the supported shape and ranges. */
function normalizeSettings(value: Partial<CAIOSettings> | null | undefined): CAIOSettings {
  const merged = { ...defaultSettings, ...(value ?? {}) }
  return {
    autoSave: Boolean(merged.autoSave),
    maxTextLength: integer(merged.maxTextLength, defaultSettings.maxTextLength, 1, 1000000),
    maxRecentClips: integer(merged.maxRecentClips, defaultSettings.maxRecentClips, 10, 100000),
    autoDeleteOldClips: Boolean(merged.autoDeleteOldClips),
    trashRetentionDays: integer(merged.trashRetentionDays, defaultSettings.trashRetentionDays, 0, 3650),
    maxImageDimension: integer(merged.maxImageDimension, defaultSettings.maxImageDimension, 256, 8192),
    keyboardHeight: integer(merged.keyboardHeight, defaultSettings.keyboardHeight, 120, 500),
    keyboardGrid: Boolean(merged.keyboardGrid),
    haptics: Boolean(merged.haptics),
    keyboardFontSize: integer(merged.keyboardFontSize, defaultSettings.keyboardFontSize, 7, 72),
    widgetSmallTap:
      merged.widgetSmallTap === "add" || merged.widgetSmallTap === "actions" ? merged.widgetSmallTap : "clips"
  }
}

export function getSettings(): CAIOSettings {
  return normalizeSettings(readStored<Partial<CAIOSettings>>(key))
}

export function updateSettings(patch: Partial<CAIOSettings>): CAIOSettings {
  const value = normalizeSettings({ ...getSettings(), ...patch })
  writeStored(key, value)
  return value
}
