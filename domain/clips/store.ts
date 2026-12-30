import { Path } from "scripting"
import type { ClipCollection, ClipItem } from "../types"
import type { ClipRow } from "../types/clips"
import { getSettings } from "../settings"
import { emitClipsChanged } from "../../lib/events"
import { logger } from "../../lib/logger"
import { exportArchive as exportArchiveImpl, importArchive as importArchiveImpl, type ImportResult } from "./archive"
import { errorMessage } from "../../lib/errors"
import { removeIfExists } from "../../lib/files"
import { appRoot } from "../../lib/paths"
import { migrateDatabase } from "./migrations"

const allCollections: ClipCollection[] = ["clips", "favorite", "trash"]

function item(row: ClipRow): ClipItem {
  return {
    id: row.id,
    kind: row.kind,
    text: row.text,
    imagePath: row.image_path,
    thumbnailPath: row.thumbnail_path,
    collection: row.collection,
    position: row.position,
    tag: row.tag,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

type FileRow = { image_path: string | null; thumbnail_path: string | null }

function fileTimeMs(value: number): number {
  // Swift dates may cross the bridge as seconds or milliseconds; normalize both.
  return value > 1e12 ? value : value * 1000
}

export class ClipStore {
  readonly root: string
  readonly databasePath: string
  readonly imageDirectory: string
  readonly thumbnailDirectory: string
  private databaseInstance: SQLite.Database | null = null
  private initialization: Promise<void> | null = null
  private initialized = false
  /** Set when an unknown database schema was backed up and recreated. */
  recoveredDatabaseBackup: string | null = null
  /** Set when a save exceeded the cap while automatic deletion is disabled. */
  private capacityNotice: { count: number; maximum: number } | null = null
  lastPasteboardChange: number | null = null
  private readonly notifyChanges: boolean

  constructor(root = appRoot, notifyChanges = true) {
    this.root = root
    this.databasePath = Path.join(root, "CAIO.sqlite")
    this.imageDirectory = Path.join(root, "images")
    this.thumbnailDirectory = Path.join(root, "thumbnails")
    this.notifyChanges = notifyChanges
    FileManager.createDirectorySync(root, true)
    // Scripting configures SQLite connections inside its own setup
    // transaction.  `PRAGMA journal_mode=WAL` is prohibited there, so WAL
    // must be selected through the native open configuration instead.
  }

  get database(): SQLite.Database {
    if (!this.databaseInstance) throw new Error("CAIO database is not open")
    return this.databaseInstance
  }

  private open(): void {
    if (this.databaseInstance) return
    this.databaseInstance = SQLite.open(this.databasePath, {
      journalMode: "wal",
      foreignKeysEnabled: true,
      readonly: false,
      label: "CAIO",
      busyMode: 5,
      maximumReaderCount: 5
    })
  }

  changed(): void {
    if (this.notifyChanges) emitClipsChanged()
  }

  private async resetIncompatibleDatabase(reason: string): Promise<void> {
    const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-")
    const backupDirectory = Path.join(this.root, "backups", `incompatible-${stamp}`)
    await FileManager.createDirectory(backupDirectory, true)
    try {
      await this.database.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    } catch {
      /* A best-effort checkpoint; the file copy below is still useful. */
    }
    for (const suffix of ["", "-wal", "-shm"]) {
      const source = `${this.databasePath}${suffix}`
      if (!(await FileManager.exists(source))) continue
      try {
        await FileManager.copyFile(source, Path.join(backupDirectory, `CAIO.sqlite${suffix}`))
      } catch (error) {
        // The main file is the only mandatory copy. A transient failure for the
        // sidecar files must not prevent the user from launching the app.
        if (suffix === "") throw error
        await logger.warn(`Unable to back up ${source}`, error)
      }
    }
    if (!(await FileManager.exists(Path.join(backupDirectory, "CAIO.sqlite"))))
      throw new Error(`Unable to back up the incompatible CAIO database: ${reason}`)
    // The rebuilt database has no rows, so orphan collection would later delete
    // media that the backed-up rows still reference. Keep a copy with the backup.
    for (const directory of ["images", "thumbnails"]) {
      const source = Path.join(this.root, directory)
      if (!(await FileManager.exists(source))) continue
      try {
        await FileManager.copyFile(source, Path.join(backupDirectory, directory))
      } catch (error) {
        await logger.warn(`Unable to back up ${source}`, error)
      }
    }
    await this.database.execute("DROP TABLE IF EXISTS clips")
    await this.database.execute("DROP TABLE IF EXISTS caio_meta")
    try {
      await this.database.execute("PRAGMA user_version = 0")
    } catch {
      /* The meta table was dropped, so the next migration starts from zero. */
    }
    await migrateDatabase(this.database, { reset: true })
    this.recoveredDatabaseBackup = backupDirectory
    await logger.warn(`Recreated CAIO database (${reason}); old files are in ${backupDirectory}`)
  }

  /** Returns the recovery path once, so remounting the UI does not repeat the alert. */
  takeRecoveryNotice(): string | null {
    const backup = this.recoveredDatabaseBackup
    this.recoveredDatabaseBackup = null
    return backup
  }

  /** Returns the over-cap notice once so the app can show a single alert. */
  takeCapacityNotice(): { count: number; maximum: number } | null {
    const notice = this.capacityNotice
    this.capacityNotice = null
    return notice
  }

  /**
   * Applies the saved-clip cap after an insert. With automatic deletion on, the
   * oldest rows (by saved date) are removed. With it off, rows are kept and an
   * over-cap notice is queued for the app because the new clip has still been
   * saved.
   */
  private async applyRetention(): Promise<void> {
    this.capacityNotice = null
    const settings = getSettings()
    const maximum = Math.max(1, Math.floor(settings.maxRecentClips))
    if (settings.autoDeleteOldClips) {
      await this.enforceRetention(maximum)
      return
    }
    const row = (await this.database.fetchOne("SELECT COUNT(*) AS value FROM clips WHERE collection = 'clips'")) as
      | { value?: number }
      | null
      | undefined
    const count = Number(row?.value ?? 0)
    if (count > maximum) this.capacityNotice = { count, maximum }
  }

  async initialize(): Promise<void> {
    if (this.initialized) return
    if (!this.initialization) {
      this.initialization = (async () => {
        await FileManager.createDirectory(this.root, true)
        await FileManager.createDirectory(this.imageDirectory, true)
        await FileManager.createDirectory(this.thumbnailDirectory, true)
        this.open()
        try {
          await migrateDatabase(this.database)
        } catch (error) {
          const message = errorMessage(error)
          if (!message.startsWith("CAIO data uses schema ")) throw error
          await this.resetIncompatibleDatabase(message)
        }
        this.initialized = true
      })()
    }
    try {
      await this.initialization
    } finally {
      this.initialization = null
    }
  }

  /** App-only housekeeping: stale trash and orphaned image files. */
  async runMaintenance(): Promise<void> {
    await this.initialize()
    await this.purgeTrash()
    await this.collectOrphanedFiles()
  }

  async list(collection: ClipCollection, search = "", limit = 0): Promise<ClipItem[]> {
    await this.initialize()
    const query = search.trim()
    const limitSql = limit > 0 ? " LIMIT ?" : ""
    const orderSql = "ORDER BY position ASC, created_at DESC, id ASC"
    const args: SQLite.DatabaseValue[] = query ? [collection, `%${query}%`, `%${query}%`] : [collection]
    if (limit > 0) args.push(limit)
    const rows = query
      ? ((await this.database.fetchAll(
          `SELECT * FROM clips WHERE collection = ? AND (text LIKE ? OR tag LIKE ?) ${orderSql}${limitSql}`,
          args
        )) as ClipRow[])
      : ((await this.database.fetchAll(
          `SELECT * FROM clips WHERE collection = ? ${orderSql}${limitSql}`,
          args
        )) as ClipRow[])
    return rows.map(item)
  }

  async get(id: string): Promise<ClipItem | null> {
    await this.initialize()
    const rows = (await this.database.fetchAll("SELECT * FROM clips WHERE id = ? LIMIT 1", [id])) as ClipRow[]
    return rows[0] ? item(rows[0]) : null
  }

  /** Per-connection SQLite revision that changes when another process commits. */
  async dataVersion(): Promise<number> {
    await this.initialize()
    const row = (await this.database.fetchOne("PRAGMA data_version")) as Record<string, unknown> | null | undefined
    if (!row) return 0
    const value = Number(Object.values(row)[0])
    return Number.isFinite(value) ? value : 0
  }

  async addText(text: string, collection: ClipCollection = "clips"): Promise<ClipItem | null> {
    await this.initialize()
    if (!text.trim()) return null
    const settings = getSettings()
    const content = text.slice(0, Math.max(1, settings.maxTextLength))
    const duplicate = (await this.database.fetchAll(
      "SELECT * FROM clips WHERE kind = 'text' AND text = ? AND collection != 'trash' LIMIT 1",
      [content]
    )) as ClipRow[]
    if (duplicate[0]) {
      if (duplicate[0].collection === collection || collection !== "clips") {
        // A re-capture is still a save: refresh its saved date so date-based
        // pruning cannot treat it as old just because the text was seen before.
        const now = Date.now()
        await this.database.execute("UPDATE clips SET created_at = ?, updated_at = ? WHERE id = ?", [
          now,
          now,
          duplicate[0].id
        ])
        await this.move(duplicate[0].id, collection, 0)
      }
      return this.get(duplicate[0].id)
    }
    const id = UUID.string()
    const now = Date.now()
    await this.database.transaction(
      [
        { sql: "UPDATE clips SET position = position + 1 WHERE collection = ?", args: [collection] },
        {
          sql: "INSERT INTO clips(id,kind,text,collection,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
          args: [id, "text", content, collection, 0, now, now]
        }
      ],
      { kind: "immediate" }
    )
    if (collection === "clips") await this.applyRetention()
    this.changed()
    return this.get(id)
  }

  async addImage(image: UIImage, collection: ClipCollection = "clips"): Promise<ClipItem | null> {
    await this.initialize()
    const id = UUID.string()
    const imageRelative = `images/${id}.jpg`
    const thumbnailRelative = `thumbnails/${id}.jpg`
    const sized = this.limitImageSize(image)
    const fullImage = sized.toJPEGData(0.9)
    const thumbnail = sized.preparingThumbnail({ width: 480, height: 480 })?.toJPEGData(0.78)
    if (!fullImage) return null
    await FileManager.writeAsData(Path.join(this.root, imageRelative), fullImage)
    if (thumbnail) await FileManager.writeAsData(Path.join(this.root, thumbnailRelative), thumbnail)
    const now = Date.now()
    try {
      await this.database.transaction(
        [
          { sql: "UPDATE clips SET position = position + 1 WHERE collection = ?", args: [collection] },
          {
            sql: "INSERT INTO clips(id,kind,text,image_path,thumbnail_path,collection,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
            args: [
              id,
              "image",
              "",
              imageRelative,
              thumbnail ? thumbnailRelative : imageRelative,
              collection,
              0,
              now,
              now
            ]
          }
        ],
        { kind: "immediate" }
      )
    } catch (error) {
      for (const relative of [imageRelative, thumbnail ? thumbnailRelative : null]) {
        if (!relative) continue
        const path = Path.join(this.root, relative)
        await removeIfExists(path)
      }
      throw error
    }
    if (collection === "clips") await this.applyRetention()
    this.changed()
    return this.get(id)
  }

  /** Downscales oversized clipboard images before the JPEG/thumbnail encode. */
  private limitImageSize(image: UIImage): UIImage {
    const maximum = Math.max(256, getSettings().maxImageDimension)
    const longest = Math.max(image.width, image.height)
    if (longest <= maximum) return image
    return image.preparingThumbnail({ width: maximum, height: maximum }) ?? image
  }

  absolutePath(relative: string | null): string | null {
    return relative ? Path.join(this.root, relative) : null
  }

  async update(id: string, values: { text?: string; tag?: string | null }): Promise<void> {
    const current = await this.get(id)
    if (!current) return
    const text =
      values.text === undefined ? current.text : values.text.slice(0, Math.max(1, getSettings().maxTextLength))
    await this.database.execute("UPDATE clips SET text = ?, tag = ?, updated_at = ? WHERE id = ?", [
      text,
      values.tag === undefined ? current.tag : values.tag,
      Date.now(),
      id
    ])
    this.changed()
  }

  async move(id: string, collection: ClipCollection, position = 0): Promise<void> {
    const current = await this.get(id)
    if (!current) return
    const count = (await this.database.fetchAll("SELECT COUNT(*) AS value FROM clips WHERE collection = ?", [
      collection
    ])) as Array<{ value: number }>
    const collectionCount = count[0]?.value ?? 0
    const maximum = current.collection === collection ? Math.max(0, collectionCount - 1) : collectionCount
    const target = Math.max(0, Math.min(position, maximum))
    const steps: SQLite.TransactionStep[] = []
    if (current.collection === collection) {
      if (current.position === target) return
      if (current.position < target)
        steps.push({
          sql: "UPDATE clips SET position = position - 1 WHERE collection = ? AND position > ? AND position <= ?",
          args: [collection, current.position, target]
        })
      else
        steps.push({
          sql: "UPDATE clips SET position = position + 1 WHERE collection = ? AND position >= ? AND position < ?",
          args: [collection, target, current.position]
        })
    } else {
      steps.push({
        sql: "UPDATE clips SET position = position - 1 WHERE collection = ? AND position > ?",
        args: [current.collection, current.position]
      })
      steps.push({
        sql: "UPDATE clips SET position = position + 1 WHERE collection = ? AND position >= ?",
        args: [collection, target]
      })
    }
    steps.push({
      sql: "UPDATE clips SET collection = ?, position = ?, updated_at = ? WHERE id = ?",
      args: [collection, target, Date.now(), id]
    })
    await this.database.transaction(steps, { kind: "immediate" })
    this.changed()
  }

  /**
   * Persists the exact row order of a collection (by id) in one transaction.
   * Used by drag reordering so the stored positions always match what the list
   * displays, regardless of which row moved or how many rows moved together.
   */
  async reorderCollection(collection: ClipCollection, ids: string[]): Promise<void> {
    await this.initialize()
    if (ids.length === 0) return
    const steps: SQLite.TransactionStep[] = ids.map((id, index) => ({
      sql: "UPDATE clips SET position = ?, updated_at = ? WHERE id = ? AND collection = ?",
      args: [index, Date.now(), id, collection]
    }))
    await this.database.transaction(steps, { kind: "immediate" })
    this.changed()
  }

  async reorder(collection: ClipCollection, from: number, to: number): Promise<void> {
    const clips = await this.list(collection)
    const moving = clips[from]
    if (moving) await this.move(moving.id, collection, to)
  }

  async remove(id: string, permanent = false): Promise<void> {
    const current = await this.get(id)
    if (!current) return
    if (!permanent && current.collection !== "trash") {
      await this.move(id, "trash", 0)
      return
    }
    await this.database.transaction(
      [
        { sql: "DELETE FROM clips WHERE id = ?", args: [id] },
        {
          sql: "UPDATE clips SET position = position - 1 WHERE collection = ? AND position > ?",
          args: [current.collection, current.position]
        }
      ],
      { kind: "immediate" }
    )
    await this.deleteFiles(current.imagePath, current.thumbnailPath)
    this.changed()
  }

  /** Bulk delete; one transaction, then file cleanup (orphans are collected later). */
  async clear(collection: ClipCollection): Promise<void> {
    await this.initialize()
    const rows = (await this.database.fetchAll("SELECT image_path, thumbnail_path FROM clips WHERE collection = ?", [
      collection
    ])) as FileRow[]
    if (rows.length === 0) return
    await this.database.transaction([{ sql: "DELETE FROM clips WHERE collection = ?", args: [collection] }], {
      kind: "immediate"
    })
    for (const row of rows) await this.deleteFiles(row.image_path, row.thumbnail_path)
    this.changed()
  }

  /** Keeps at most `maxRecentClips` auto-captured entries, deleting the oldest by saved date. */
  async enforceRetention(maxRecentClips = getSettings().maxRecentClips): Promise<number> {
    await this.initialize()
    const maximum = Math.max(1, Math.floor(maxRecentClips))
    const rows = (await this.database.fetchAll(
      `SELECT id, image_path, thumbnail_path FROM clips WHERE collection = 'clips'
       ORDER BY created_at DESC, id DESC LIMIT -1 OFFSET ?`,
      [maximum]
    )) as Array<FileRow & { id: string }>
    if (rows.length === 0) return 0
    await this.database.transaction(
      rows.map(row => ({ sql: "DELETE FROM clips WHERE id = ?", args: [row.id] })),
      { kind: "immediate" }
    )
    for (const row of rows) await this.deleteFiles(row.image_path, row.thumbnail_path)
    await this.normalizePositions("clips")
    this.changed()
    return rows.length
  }

  /** Deletes trash entries older than `trashRetentionDays`; 0 disables the sweep. */
  async purgeTrash(trashRetentionDays = getSettings().trashRetentionDays): Promise<number> {
    await this.initialize()
    const days = Math.floor(trashRetentionDays)
    if (!Number.isFinite(days) || days <= 0) return 0
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
    const rows = (await this.database.fetchAll(
      "SELECT id, image_path, thumbnail_path FROM clips WHERE collection = 'trash' AND updated_at < ?",
      [cutoff]
    )) as Array<FileRow & { id: string }>
    if (rows.length === 0) return 0
    await this.database.transaction(
      rows.map(row => ({ sql: "DELETE FROM clips WHERE id = ?", args: [row.id] })),
      { kind: "immediate" }
    )
    for (const row of rows) await this.deleteFiles(row.image_path, row.thumbnail_path)
    await this.normalizePositions("trash")
    this.changed()
    return rows.length
  }

  /**
   * Deletes image/thumbnail files that no row references. Files younger than
   * `minimumAgeMs` are skipped so a concurrent capture cannot lose its files
   * between the row snapshot and the directory scan.
   */
  async collectOrphanedFiles(minimumAgeMs = 10 * 60 * 1000): Promise<number> {
    await this.initialize()
    const rows = (await this.database.fetchAll("SELECT image_path, thumbnail_path FROM clips")) as FileRow[]
    const referenced = new Set<string>()
    for (const row of rows) {
      if (row.image_path) referenced.add(row.image_path)
      if (row.thumbnail_path) referenced.add(row.thumbnail_path)
    }
    let removed = 0
    const now = Date.now()
    for (const [directory, prefix] of [
      [this.imageDirectory, "images"],
      [this.thumbnailDirectory, "thumbnails"]
    ] as const) {
      if (!(await FileManager.exists(directory))) continue
      for (const name of await FileManager.readDirectory(directory)) {
        if (name.startsWith(".")) continue
        if (referenced.has(`${prefix}/${name}`)) continue
        const path = Path.join(directory, name)
        try {
          const stat = await FileManager.stat(path)
          if (stat.type !== "file") continue
          if (now - fileTimeMs(stat.modificationDate) < minimumAgeMs) continue
          await FileManager.remove(path)
          removed++
        } catch (error) {
          await logger.warn("Unable to inspect clip file", { path, error })
        }
      }
    }
    if (removed > 0) await logger.info(`Removed ${removed} orphaned CAIO clip file(s)`)
    return removed
  }

  /** Renumbers a collection to 0..n-1; callers outside a move use this after bulk writes. */
  async normalizePositions(collection: ClipCollection): Promise<void> {
    const rows = (await this.database.fetchAll(
      "SELECT id, position FROM clips WHERE collection = ? ORDER BY position ASC, created_at DESC, id ASC",
      [collection]
    )) as Array<{ id: string; position: number }>
    const steps: SQLite.TransactionStep[] = []
    rows.forEach((row, index) => {
      if (row.position !== index)
        steps.push({ sql: "UPDATE clips SET position = ? WHERE id = ?", args: [index, row.id] })
    })
    if (steps.length > 0) await this.database.transaction(steps, { kind: "immediate" })
  }

  private async deleteFiles(...relativePaths: Array<string | null>): Promise<void> {
    const unique = new Set(relativePaths.filter((value): value is string => Boolean(value)))
    for (const relative of unique) {
      const path = this.absolutePath(relative)!
      try {
        await removeIfExists(path)
      } catch (error) {
        await logger.warn("Unable to remove clip file", { relative, error })
      }
    }
  }

  async capturePasteboard(): Promise<ClipItem | null> {
    const change = await Pasteboard.changeCount
    if (change === this.lastPasteboardChange) return null
    this.lastPasteboardChange = change
    const image = await Pasteboard.getImage()
    if (image) return this.addImage(image)
    return this.addText((await Pasteboard.getString()) ?? "")
  }

  async exportArchive(): Promise<string> {
    return exportArchiveImpl(this)
  }

  async importArchive(path: string): Promise<ImportResult> {
    const result = await importArchiveImpl(this, path)
    for (const collection of allCollections) await this.normalizePositions(collection)
    // Keep files written by a concurrent capture in the last minute.
    await this.collectOrphanedFiles(60 * 1000)
    this.changed()
    return result
  }
}

export const clipStore = new ClipStore()
