import { Path, Script } from "scripting"

/**
 * CAIO has not been released, so its version stays on 0.x. Settings shows
 * `Script.metadata.version`, which is a string by contract and does not say
 * which part of `script.json` it came from — this module is where that string
 * is turned into what the About footer prints and what the self-tests assert.
 */

/** The pre-1.0 series. The first public release is the one that moves the major. */
export const unreleasedMajor = 0

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

/** Splits a `major.minor.patch` string; `null` for anything else, so callers can report it. */
export function parseVersion(value: string): { major: number; minor: number; patch: number } | null {
  const match = versionPattern.exec(value.trim())
  if (!match) return null
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

/**
 * True when `value` is a version this build may carry: well formed, and still
 * on the unreleased major. A `1.x` reading means the manifest was bumped to a
 * release number and the app is claiming to have shipped.
 */
export function isUnreleasedVersion(value: string): boolean {
  const parsed = parseVersion(value)
  return parsed !== null && parsed.major === unreleasedMajor
}

/**
 * The About footer's "CAIO 0.0.1". A malformed or released-out-of-band value is
 * passed through unchanged rather than hidden — the self-test reports the same
 * value as a failure, so the two never silently disagree.
 */
export function versionLabel(value: string): string {
  return `CAIO ${value.trim()}`
}

/** The manifest beside `script.json`, so a self-test compares against the file rather than the footer. */
export function manifestPath(directory = Script.directory): string {
  return Path.join(directory, "script.json")
}
