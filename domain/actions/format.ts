/**
 * Single-file Action format.
 *
 * A CAIO Action is one `.js` file: a metadata header followed by the script.
 * That file is the whole artifact — it can be AirDropped, committed to a gist
 * or saved to Files as-is.
 *
 * // ==CAIO Action==
 * // @name Uppercase
 * // @description Uppercases the clipboard text
 * // @category Text
 * // @icon textformat
 * // @color systemBlue
 * // @needs-app false
 * // @version 1
 * // ==/CAIO Action==
 *
 * module.exports = async function (ctx) { … }
 */

import type { ActionDraft } from "../types"

const startMarker = "// ==CAIO Action=="
const endMarker = "// ==/CAIO Action=="
const maxSourceLength = 1_000_000

export const exportedFileSuffix = ".caio.js"

type RawFields = Record<string, string>

function clean(value: string | undefined): string {
  return (value ?? "").replace(/[\r\n]+/g, " ").trim()
}

function clamp(value: string, maximum: number): string {
  return value.length > maximum ? value.slice(0, maximum) : value
}

function parseBoolean(value: string | undefined): boolean {
  const normalized = clean(value).toLowerCase()
  return normalized === "true" || normalized === "yes" || normalized === "1"
}

function splitFile(content: string): { fields: RawFields; source: string } {
  const fields: RawFields = {}
  const lines = content.split(/\r?\n/)
  const start = lines.findIndex(line => line.trim() === startMarker)
  if (start === -1) return { fields, source: content }
  const end = lines.findIndex((line, index) => index > start && line.trim() === endMarker)
  if (end === -1) throw new Error(`Action header is missing ${endMarker}`)
  for (const line of lines.slice(start + 1, end)) {
    const match = /^\s*\/\/\s*@([a-zA-Z0-9-]+)\s*(.*)$/.exec(line)
    if (match) fields[match[1].toLowerCase()] = match[2].trim()
  }
  return { fields, source: lines.slice(end + 1).join("\n") }
}

function metadataFromFields(fields: RawFields, fallbackName: string): Omit<ActionDraft, "source"> {
  const name = clamp(clean(fields.name) || fallbackName, 120)
  if (!name.trim()) throw new Error("Action needs a name")
  const version = Number.parseInt(clean(fields.version), 10)
  return {
    name,
    description: clamp(clean(fields.description), 500),
    category: clamp(clean(fields.category) || "General", 80),
    icon: clamp(clean(fields.icon) || "bolt", 80),
    color: clamp(clean(fields.color) || "systemBlue", 80),
    needsApp: parseBoolean(fields["needs-app"]),
    version: Number.isFinite(version) && version > 0 ? version : 1
  }
}

/** Parses a shareable Action file. Metadata is optional; the source is required. */
export function parseActionFile(content: string, fallbackName: string): ActionDraft {
  const { fields, source } = splitFile(content)
  const trimmedSource = source.replace(/^\s*\n/, "").trim()
  if (!trimmedSource) throw new Error("Action source is empty")
  if (trimmedSource.length > maxSourceLength) throw new Error("Action source is larger than 1 MB")
  return { ...metadataFromFields(fields, fallbackName), source: trimmedSource }
}

/** Parses only the metadata header shown by "Edit Info"; rejects a deleted header. */
export function parseActionHeader(content: string, fallbackName: string): Omit<ActionDraft, "source"> {
  if (!content.includes(startMarker)) throw new Error(`Action header is missing ${startMarker}`)
  return metadataFromFields(splitFile(content).fields, fallbackName)
}

function headerLines(action: ActionDraft): string[] {
  const lines = [startMarker, `// @name ${clean(action.name)}`]
  if (action.description.trim()) lines.push(`// @description ${clean(action.description)}`)
  lines.push(`// @category ${clean(action.category)}`)
  lines.push(`// @icon ${clean(action.icon)}`)
  lines.push(`// @color ${clean(action.color)}`)
  if (action.needsApp) lines.push("// @needs-app true")
  if (action.version > 1) lines.push(`// @version ${Math.floor(action.version)}`)
  lines.push(endMarker)
  return lines
}

/** Serializes only the metadata header, for the "Edit Info" code editor. */
export function serializeActionHeader(action: ActionDraft): string {
  return headerLines(action).join("\n")
}

/** Serializes metadata + source into the single-file format used for sharing. */
export function serializeActionFile(action: ActionDraft): string {
  return [...headerLines(action), "", action.source.replace(/\s+$/, ""), ""].join("\n")
}
