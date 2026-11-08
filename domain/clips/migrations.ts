/**
 * Schema versioning for the CAIO SQLite database.
 *
 * The schema version is recorded in a tiny `caio_meta` table. That row is the
 * only marker this app reads: Scripting's `database.schemaVersion()` returns
 * SQLite's internal schema cookie (which changes on every CREATE/DROP), not
 * `PRAGMA user_version`, so using it made every rebuild look like a mysterious
 * newer schema. `PRAGMA user_version` is still written for external tooling,
 * but it is best-effort and never authoritative. Every migration is idempotent
 * so an existing database without a meta row adopts the current schema on first
 * launch. Keep statements additive; the import path reads rows through a column
 * whitelist rather than `SELECT *`.
 */

import { logger } from "../../lib/logger"

export const currentSchemaVersion = 1

/** Columns this build reads and writes; a newer database is only opened when these exist. */
const requiredClipColumns = [
  "id",
  "kind",
  "text",
  "image_path",
  "thumbnail_path",
  "collection",
  "position",
  "tag",
  "created_at",
  "updated_at"
]

interface SchemaMigration {
  version: number
  statements: SQLite.TransactionStep[]
}

const schemaVersionKey = "schema_version"

const createClipsTable = `CREATE TABLE IF NOT EXISTS clips (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('text','image')),
  text TEXT NOT NULL DEFAULT '',
  image_path TEXT,
  thumbnail_path TEXT,
  collection TEXT NOT NULL CHECK(collection IN ('clips','favorite','trash')),
  position INTEGER NOT NULL,
  tag TEXT,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
)`

const createMetaTable = `CREATE TABLE IF NOT EXISTS caio_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
)`

export const schemaMigrations: SchemaMigration[] = [
  {
    version: 1,
    statements: [
      { sql: createClipsTable },
      { sql: "CREATE INDEX IF NOT EXISTS clips_collection_position ON clips(collection, position)" },
      { sql: "CREATE INDEX IF NOT EXISTS clips_text ON clips(text)" },
      { sql: createMetaTable }
    ]
  }
]

/** Reads the recorded schema version; a database without a marker starts at 0. */
export async function readSchemaVersion(database: SQLite.Database): Promise<number> {
  try {
    const row = (await database.fetchOne("SELECT value FROM caio_meta WHERE key = ?", [schemaVersionKey])) as
      | { value?: string }
      | null
      | undefined
    const recorded = Number(row?.value ?? NaN)
    return row && Number.isFinite(recorded) ? recorded : 0
  } catch {
    // No meta table yet: this is a database from before schema versioning (or a
    // fresh file). The additive migration below creates the table and records 1.
    return 0
  }
}

/** A newer database may still be row-compatible if it only added columns/indexes. */
async function isRowCompatible(database: SQLite.Database): Promise<boolean> {
  try {
    // A real read is more reliable than table/column introspection through the
    // Scripting wrapper. It throws for a missing table or missing columns and
    // succeeds (returning null) for an empty but valid table.
    await database.fetchOne(`SELECT ${requiredClipColumns.join(", ")} FROM clips LIMIT 1`)
    return true
  } catch (error) {
    await logger.warn("Unable to read the CAIO clips table with the current schema", error)
    return false
  }
}

/** Brings a database up to `currentSchemaVersion`; refuses to run on an incompatible newer schema. */
export async function migrateDatabase(database: SQLite.Database, options: { reset?: boolean } = {}): Promise<number> {
  // A recovery reset has already dropped the tables, so the old marker must not
  // be trusted even if `PRAGMA user_version = 0` was rejected by the wrapper.
  let version = options.reset ? 0 : await readSchemaVersion(database)
  if (!options.reset && version > currentSchemaVersion) {
    if (!(await isRowCompatible(database)))
      throw new Error(`CAIO data uses schema ${version}, but this build supports ${currentSchemaVersion}`)
    // This happens when a test build already advanced the marker. The clips
    // columns this build needs are present, so keep the user's data instead of
    // blocking every host; a future build with a real migration owns the marker.
    await logger.warn(
      `CAIO data uses schema ${version}; opening it read/write because the clips table is compatible with schema ${currentSchemaVersion}`
    )
    return version
  }
  try {
    await database.execute(createMetaTable)
    if (version > 0)
      await database.execute("INSERT OR REPLACE INTO caio_meta(key, value) VALUES(?, ?)", [
        schemaVersionKey,
        String(version)
      ])
  } catch {
    /* The pragma alone is enough; a fresh migration recreates the meta table. */
  }
  for (const migration of schemaMigrations) {
    if (migration.version <= version) continue
    // Record the marker in the same transaction as the DDL. If the marker write
    // fails, the schema change rolls back too, so the next launch cannot read a
    // stale/newer version and rebuild data that was just created.
    await database.transaction(
      [
        ...migration.statements,
        {
          sql: "INSERT OR REPLACE INTO caio_meta(key, value) VALUES(?, ?)",
          args: [schemaVersionKey, String(migration.version)]
        }
      ],
      { kind: "immediate" }
    )
    try {
      await database.execute(`PRAGMA user_version = ${migration.version}`)
    } catch {
      /* The meta row above already records this migration. */
    }
    version = migration.version
  }
  return version
}
