import { Path } from "scripting"
import { ClipStore } from "../../domain/clips"
import { currentSchemaVersion, readSchemaVersion, schemaMigrations } from "../../domain/clips/migrations"
import { removeIfExists } from "../files"
import { assert } from "./assert"

export async function runClipSelfTests(store: ClipStore, temporaryArtifacts: string[]): Promise<string[]> {
  const passed: string[] = []

  await store.initialize()
  const journal = (await SQLite.open(store.databasePath).fetchOne("PRAGMA journal_mode")) as { journal_mode: string }
  assert(journal.journal_mode.toLowerCase() === "wal", "database is not using WAL")
  assert((await readSchemaVersion(store.database)) >= 1, "database schema version was not recorded")
  await store.initialize()
  assert((await readSchemaVersion(store.database)) >= 1, "initialize is not idempotent")
  passed.push("initialize/WAL/schema version")

  const first = await store.addText("alpha")
  const second = await store.addText("beta")
  assert(first && second, "CRUD insert failed")
  assert((await store.list("clips"))[0]?.text === "beta", "new item ordering failed")
  await store.update(first.id, { text: "alpha edited", tag: "sample" })
  assert((await store.list("clips", "sample"))[0]?.id === first.id, "text/tag search failed")
  assert((await store.list("clips", "", 1)).length === 1, "list limit was ignored")
  passed.push("CRUD/order/search/tags/limit")

  await store.move(first.id, "favorite", 0)
  assert((await store.list("favorite"))[0]?.id === first.id, "favorite move failed")
  await store.remove(second.id)
  assert((await store.list("trash"))[0]?.id === second.id, "trash move failed")
  await store.move(second.id, "clips", 0)
  assert((await store.list("clips"))[0]?.id === second.id, "trash restore failed")
  const third = await store.addText("gamma")
  assert(third, "reorder setup failed")
  await store.reorder("clips", 0, 1)
  assert((await store.list("clips"))[1]?.id === third.id, "downward reorder failed")
  passed.push("favorite/trash/restore/reorder")

  const duplicate = await store.addText("alpha edited")
  assert(duplicate?.id === first.id, "duplicate text was not coalesced")
  assert(duplicate.collection === "favorite", "capturing a favorite moved it out of favorites")
  const concurrent = await Promise.all([store.list("clips"), store.list("favorite"), store.list("trash")])
  assert(concurrent.length === 3, "concurrent reads failed")
  passed.push("duplicate/concurrent reads")

  await store.enforceRetention(2)
  assert((await store.list("clips")).length <= 2, "retention cap was not enforced")

  const pixel = UIImage.fromBase64String(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nQAAAABJRU5ErkJggg=="
  )
  assert(pixel, "image fixture could not be decoded")
  const image = await store.addImage(pixel)
  assert(image?.imagePath && (await FileManager.exists(store.absolutePath(image.imagePath)!)), "image storage failed")
  passed.push("image/original/thumbnail")

  const archive = await store.exportArchive()
  temporaryArtifacts.push(archive)
  const transient = await store.addText("not in archive")
  assert(transient, "archive setup failed")
  const imported = await store.importArchive(archive)
  assert(imported.imported > 0, "archive import reported no clips")
  assert(await FileManager.exists(imported.backupPath), "archive import did not keep a safety backup")
  assert(
    !(await store.list("clips")).some(value => value.text === "not in archive"),
    "archive restore did not replace current rows"
  )
  passed.push("archive export/import/backup")

  const orphan = Path.join(store.imageDirectory, "orphan.jpg")
  await FileManager.writeAsString(orphan, "orphan")
  const removed = await store.collectOrphanedFiles(0)
  assert(removed >= 1 && !(await FileManager.exists(orphan)), "orphaned image file was not collected")
  passed.push("orphan collection")

  // A database created before schema versioning (user_version 0) must be adopted in place.
  const migrationRoot = Path.join(FileManager.temporaryDirectory, `caio-migrate-${UUID.string()}`)
  await FileManager.createDirectory(migrationRoot, true)
  const legacyDatabase = SQLite.open(Path.join(migrationRoot, "CAIO.sqlite"))
  for (const statement of schemaMigrations[0].statements) await legacyDatabase.execute(statement.sql)
  // SQLite's schema cookie advances on DDL but is not a schema version. Bump it
  // so a regression that reads `database.schemaVersion()` opens this database as
  // a fake "newer" schema instead of migrating it.
  await legacyDatabase.execute("CREATE TABLE schema_cookie_probe (id INTEGER)")
  await legacyDatabase.execute(
    "INSERT INTO clips(id,kind,text,collection,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
    ["legacy-row", "text", "legacy", "clips", 0, Date.now(), Date.now()]
  )
  const migratedStore = new ClipStore(migrationRoot, false)
  try {
    await migratedStore.initialize()
    assert(
      (await readSchemaVersion(migratedStore.database)) === currentSchemaVersion,
      "legacy database was not migrated to the current schema marker"
    )
    assert((await migratedStore.list("clips"))[0]?.text === "legacy", "legacy row was lost during migration")
    passed.push("schema migration adoption")
  } finally {
    try {
      await removeIfExists(migrationRoot)
    } catch {
      /* temporary directory removal is best effort */
    }
  }

  const rollbackDatabase = SQLite.open(Path.join(store.root, "rollback.sqlite"))
  await rollbackDatabase.execute("CREATE TABLE values_test(value TEXT UNIQUE)")
  let rejected = false
  try {
    await rollbackDatabase.transaction([
      { sql: "INSERT INTO values_test(value) VALUES(?)", args: ["one"] },
      { sql: "INSERT INTO missing_table(value) VALUES(?)", args: ["fail"] }
    ])
  } catch {
    rejected = true
  }
  const rows = (await rollbackDatabase.fetchAll("SELECT value FROM values_test")) as Array<{ value: string }>
  assert(rejected && rows.length === 0, "transaction did not roll back")
  passed.push("transaction rollback")

  return passed
}
