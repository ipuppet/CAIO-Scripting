import { Path } from "scripting"
import {
  ActionRuntime,
  ActionStore,
  compileActionSource,
  parseActionFile,
  serializeActionFile
} from "../../domain/actions"
import type { ClipStore } from "../../domain/clips"
import { removeIfExists } from "../files"
import { assert } from "./assert"

export async function runActionSelfTests(root: string, store: ClipStore): Promise<string[]> {
  const passed: string[] = []
  const actionStore = new ActionStore(Path.join(root, "actions-tests"))
  await actionStore.initialize()
  const runtime = new ActionRuntime(actionStore, store)

  assert(
    (await actionStore.list()).some(action => action.id.startsWith("builtin-")),
    "built-in actions not seeded"
  )

  const created = await actionStore.create("Self Test")
  created.source = "module.exports = async function (ctx) { return 'value:' + ctx.env }"
  await actionStore.save(created)
  assert((await runtime.run(created.id, { env: "app" })) === "value:app", "action execution failed")
  passed.push("action create/run")

  const file = serializeActionFile({ ...created, description: "Description", needsApp: true })
  const parsed = parseActionFile(file, "fallback")
  assert(
    parsed.name === "Self Test" && parsed.description === "Description" && parsed.needsApp,
    "single-file format round trip failed"
  )
  assert(file.includes("// ==CAIO Action=="), "serialized file has no header marker")
  passed.push("single-file format")

  const needsApp = await actionStore.create("Needs App")
  needsApp.needsApp = true
  needsApp.source = "module.exports = async function () { return 1 }"
  await actionStore.save(needsApp)
  let hostRejected = false
  try {
    await runtime.run(needsApp.id, { env: "widget" })
  } catch {
    hostRejected = true
  }
  assert(hostRejected, "needsApp action ran inside a widget host")

  let invalidSourceRejected = false
  try {
    await actionStore.save({ ...created, source: "module.exports = " })
  } catch {
    invalidSourceRejected = true
  }
  assert(invalidSourceRejected, "invalid action source was accepted")
  passed.push("needsApp/invalid source")

  const exported = await actionStore.export(created.id)
  try {
    assert(exported.endsWith(".caio.js"), "exported action is not a single .caio.js file")
    const draft = await actionStore.inspectImport(exported)
    const installed = await actionStore.install(draft)
    assert((await runtime.run(installed.id, { env: "widget" })) === "value:widget", "imported action failed")
  } finally {
    await removeIfExists(exported)
  }
  passed.push("action export/import")

  const clip = await store.addText("self-test-clip")
  assert(clip, "self-test clip creation failed")
  const update = await actionStore.create("Update")
  update.source =
    "module.exports = async function (ctx) { await ctx.update('updated'); return (await ctx.clips('clips')).length }"
  await actionStore.save(update)
  const count = (await runtime.run(update.id, { env: "app", clip })) as number
  assert(count >= 1 && (await store.get(clip.id))?.text === "updated", "ctx.update/clips failed")
  passed.push("context update/clips")

  // The trigger travels whole: an Action sees the clip it was run on, not just an id.
  const trigger = await actionStore.create("Trigger")
  trigger.source =
    "module.exports = async function (ctx) { return { id: ctx.clip && ctx.clip.id, kind: ctx.clip && ctx.clip.kind, tag: ctx.clip && ctx.clip.tag, text: ctx.text } }"
  await actionStore.save(trigger)
  type Seen = { id: string | null; kind: string; tag: string | null; text: string } | null
  // `update` above rewrote the clip's text, so compare against the store, not the old snapshot.
  const stored = await store.get(clip.id)
  const seen = (await runtime.run(trigger.id, { env: "clipboard", clip })) as Seen
  assert(seen?.id === clip.id, "ctx.clip is not the triggering clip")
  assert(seen?.kind === clip.kind && seen?.tag === clip.tag, "ctx.clip lost the clip's own fields")
  assert(seen?.text === (stored?.text ?? clip.text), "ctx.text is not the clip text")
  const buffered = (await runtime.run(trigger.id, { env: "clipboard", clip, text: "buffer" })) as Seen
  assert(buffered?.text === "buffer", "ctx.text ignored the caller text")
  const bare = (await runtime.run(trigger.id, { env: "app" })) as Seen
  assert(bare?.id === null && bare?.text === "", "ctx.clip/ctx.text must be empty without a trigger")
  passed.push("context clip/text")
  await actionStore.remove(trigger.id)

  await actionStore.remove(update.id)
  assert((await actionStore.load(update.id)) === null, "action removal failed")
  passed.push("action removal")

  assert(
    (await compileActionSource("exports.default = async function (ctx) { return ctx.env }")({ env: "ok" } as any)) ===
      "ok",
    "exports.default compile failed"
  )
  assert(
    (await compileActionSource("async function(ctx) { return ctx.env }")({ env: "expression" } as any)) ===
      "expression",
    "function expression compile failed"
  )
  let invalidCompileRejected = false
  try {
    compileActionSource("module.exports = async function(")
  } catch {
    invalidCompileRejected = true
  }
  assert(invalidCompileRejected, "invalid action source compiled")
  passed.push("compile forms")

  return passed
}
