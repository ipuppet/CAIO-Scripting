import { Path } from "scripting"
import type { CAIOSettings } from "../settings"
import { getSettings, updateSettings } from "../settings"
import type { ClipRow } from "../types/clips"
import { logger } from "../../lib/logger"
import { removeIfExists } from "../../lib/files"
import { actionsRoot } from "../../lib/paths"
import { currentSchemaVersion } from "./migrations"

const archiveFormat = "caio-archive"
const archiveVersion = 1
const backupDirectoryName = "backups"
const maxBackups = 2

export interface ImportResult {
  backupPath: string
  imported: number
}

interface ArchiveHost {
  root: string
  databasePath: string
  imageDirectory: string
  thumbnailDirectory: string
  database: SQLite.Database
  initialize(): Promise<void>
  changed(): void
}

type ArchiveManifest = {
  format?: string
  version?: number
  schemaVersion?: number
  exportedAt?: number
  settings?: Partial<CAIOSettings>
  counts?: { clips?: number }
}

const insertClipSql =
  "INSERT INTO clips(id,kind,text,image_path,thumbnail_path,collection,position,tag,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)"

const clipColumns = "id, kind, text, image_path, thumbnail_path, collection, position, tag, created_at, updated_at"

/**
 * Exports clips as JSON rows instead of copying a live SQLite file. Row export is
 * immune to WAL checkpoint failures and remains readable if the table schema
 * evolves; the archive's schemaVersion drives any future row conversion.
 */
export async function exportArchive(host: ArchiveHost): Promise<string> {
  await host.initialize()
  const rows = (await host.database.fetchAll(
    `SELECT ${clipColumns} FROM clips ORDER BY collection, position ASC, created_at DESC, id ASC`
  )) as ClipRow[]
  const staging = Path.join(FileManager.temporaryDirectory, `caio-export-${UUID.string()}`)
  await FileManager.createDirectory(staging, true)
  try {
    const manifest: ArchiveManifest = {
      format: archiveFormat,
      version: archiveVersion,
      schemaVersion: currentSchemaVersion,
      exportedAt: Date.now(),
      settings: getSettings(),
      counts: { clips: rows.length }
    }
    await FileManager.writeAsString(Path.join(staging, "manifest.json"), JSON.stringify(manifest, null, 2))
    await FileManager.writeAsString(Path.join(staging, "clips.json"), JSON.stringify(rows))
    for (const [source, name] of [
      [host.imageDirectory, "images"],
      [host.thumbnailDirectory, "thumbnails"],
      // Archiving a store rooted elsewhere must still find that root's actions folder.
      [Path.join(host.root, Path.basename(actionsRoot)), "actions"]
    ] as const) {
      if (await FileManager.exists(source)) await FileManager.copyFile(source, Path.join(staging, name))
    }
    const destination = Path.join(
      FileManager.temporaryDirectory,
      `CAIO-${new Date().toISOString().replaceAll(":", "-")}.zip`
    )
    await FileManager.zip(staging, destination, false)
    return destination
  } finally {
    await removeIfExists(staging)
  }
}

/**
 * Replaces the local dataset with an archive. Files are merged before the row
 * transaction so a crash leaves extra files (later collected as orphans) rather
 * than rows pointing at missing images. A full archive of the current state is
 * written to `CAIO/backups/` first, and the two newest backups are retained.
 */
export async function importArchive(host: ArchiveHost, path: string): Promise<ImportResult> {
  await host.initialize()
  const staging = Path.join(FileManager.temporaryDirectory, `caio-import-${UUID.string()}`)
  await FileManager.createDirectory(staging, true)
  try {
    await FileManager.unzip(path, staging)
    const manifestPath = Path.join(staging, "manifest.json")
    if (!(await FileManager.exists(manifestPath))) throw new Error("Not a Scripting CAIO archive")
    const manifest = JSON.parse(await FileManager.readAsString(manifestPath)) as ArchiveManifest
    if (manifest.format !== archiveFormat || manifest.version !== archiveVersion)
      throw new Error("Unsupported CAIO archive")
    const archiveSchema = Number(manifest.schemaVersion ?? 0)
    if (!Number.isInteger(archiveSchema) || archiveSchema < 1) throw new Error("Archive schema version is missing")
    if (archiveSchema > currentSchemaVersion)
      throw new Error(`Archive uses schema ${archiveSchema}, but this build supports ${currentSchemaVersion}`)

    const clips = validateClipRows(await readArchiveRows(staging))
    const backupPath = await createBackup(host)
    for (const directory of ["images", "thumbnails", "actions"]) await mergeDirectory(staging, directory, host.root)
    for (const clip of clips) {
      if (clip.kind !== "image" || !clip.image_path) continue
      if (!(await FileManager.exists(Path.join(host.root, clip.image_path))))
        throw new Error(`Archive is missing clip image ${clip.image_path}`)
      if (clip.thumbnail_path && !(await FileManager.exists(Path.join(host.root, clip.thumbnail_path))))
        clip.thumbnail_path = clip.image_path
    }

    const steps: SQLite.TransactionStep[] = [{ sql: "DELETE FROM clips" }]
    for (const clip of clips) {
      steps.push({
        sql: insertClipSql,
        args: [
          clip.id,
          clip.kind,
          clip.text,
          clip.image_path,
          clip.thumbnail_path,
          clip.collection,
          clip.position,
          clip.tag,
          clip.created_at,
          clip.updated_at
        ]
      })
    }
    await host.database.transaction(steps, { kind: "immediate" })
    if (manifest.settings) updateSettings(manifest.settings)
    try {
      await pruneArchivedActions(host.root, staging)
    } catch (error) {
      await logger.warn("Unable to prune old action packages after import", error)
    }
    return { backupPath, imported: clips.length }
  } finally {
    await removeIfExists(staging)
  }
}

async function readArchiveRows(staging: string): Promise<unknown[]> {
  const rowsPath = Path.join(staging, "clips.json")
  if (!(await FileManager.exists(rowsPath))) throw new Error("Archive clip list is missing")
  const parsed = JSON.parse(await FileManager.readAsString(rowsPath)) as unknown
  if (!Array.isArray(parsed)) throw new Error("Archive clip list is invalid")
  return parsed
}

const collections = new Set(["clips", "favorite", "trash"])

function relativePath(value: unknown, id: string): string | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value !== "string") throw new Error(`Clip ${id} has an invalid file path`)
  const normalized = value.replaceAll("\\", "/")
  if (normalized.startsWith("/") || normalized.split("/").includes(".."))
    throw new Error(`Clip ${id} has an unsafe file path`)
  return normalized
}

function validateClipRows(values: unknown[]): ClipRow[] {
  const rows: ClipRow[] = []
  const ids = new Set<string>()
  for (const value of values) {
    if (!value || typeof value !== "object") throw new Error("Archive contains an invalid clip entry")
    const row = value as Record<string, unknown>
    const id = typeof row.id === "string" ? row.id : ""
    if (!id) throw new Error("Archive contains a clip without an id")
    if (ids.has(id)) throw new Error(`Archive contains duplicate clip id ${id}`)
    ids.add(id)
    if (row.kind !== "text" && row.kind !== "image") throw new Error(`Clip ${id} has an unknown kind`)
    if (typeof row.collection !== "string" || !collections.has(row.collection))
      throw new Error(`Clip ${id} has an unknown collection`)
    const position = Number(row.position)
    if (!Number.isInteger(position) || position < 0) throw new Error(`Clip ${id} has an invalid position`)
    const createdAt = Number(row.created_at)
    const updatedAt = Number(row.updated_at)
    if (!Number.isFinite(createdAt) || !Number.isFinite(updatedAt)) throw new Error(`Clip ${id} has invalid timestamps`)
    rows.push({
      id,
      kind: row.kind,
      text: typeof row.text === "string" ? row.text : "",
      image_path: relativePath(row.image_path, id),
      thumbnail_path: relativePath(row.thumbnail_path, id),
      collection: row.collection as ClipRow["collection"],
      position,
      tag: row.tag === null || row.tag === undefined ? null : String(row.tag),
      created_at: createdAt,
      updated_at: updatedAt
    })
  }
  return rows
}

async function mergeDirectory(staging: string, name: string, root: string): Promise<void> {
  const source = Path.join(staging, name)
  if (!(await FileManager.exists(source))) return
  const destination = Path.join(root, name)
  await FileManager.createDirectory(destination, true)
  for (const entry of await FileManager.readDirectory(source)) {
    if (entry.startsWith(".")) continue
    const target = Path.join(destination, entry)
    await removeIfExists(target)
    await FileManager.copyFile(Path.join(source, entry), target)
  }
}

/** Removes action packages that the imported archive did not contain. */
async function pruneArchivedActions(root: string, staging: string): Promise<void> {
  const destination = Path.join(root, "actions")
  if (!(await FileManager.exists(destination))) return
  const source = Path.join(staging, "actions")
  const keep = new Set<string>()
  if (await FileManager.exists(source))
    for (const entry of await FileManager.readDirectory(source)) if (!entry.startsWith(".")) keep.add(entry)
  for (const entry of await FileManager.readDirectory(destination)) {
    if (entry.startsWith(".") || keep.has(entry)) continue
    await FileManager.remove(Path.join(destination, entry))
  }
}

async function createBackup(host: ArchiveHost): Promise<string> {
  const directory = Path.join(host.root, backupDirectoryName)
  await FileManager.createDirectory(directory, true)
  const temporary = await exportArchive(host)
  const destination = Path.join(directory, `CAIO-backup-${new Date().toISOString().replaceAll(":", "-")}.zip`)
  try {
    await FileManager.copyFile(temporary, destination)
  } finally {
    await removeIfExists(temporary)
  }
  const entries = (await FileManager.readDirectory(directory)).filter(name => name.endsWith(".zip")).sort()
  for (const name of entries.slice(0, Math.max(0, entries.length - maxBackups))) {
    await FileManager.remove(Path.join(directory, name))
  }
  return destination
}
