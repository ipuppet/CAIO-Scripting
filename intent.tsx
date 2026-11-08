import { Intent, Script } from "scripting"
import { clipImage, clipStore } from "./domain/clips"
import { runActionFromHost } from "./domain/actions"
import type { ClipCollection } from "./domain/types"
import { errorMessage } from "./lib/errors"

async function main() {
  await clipStore.initialize()
  const shortcut = Intent.shortcutParameter?.value
  const query: Record<string, any> = {
    ...(shortcut && typeof shortcut === "object" && !Array.isArray(shortcut) ? shortcut : {}),
    ...Script.queryParameters
  }
  if (query.table !== undefined && query.table !== "clips" && query.table !== "favorite")
    throw new Error("table must be clips or favorite")
  const collection: ClipCollection = query.table === "favorite" ? "favorite" : "clips"

  if (Intent.imagePathsParameter?.length) {
    let saved = 0
    for (const path of Intent.imagePathsParameter) {
      const image = UIImage.fromFile(path)
      if (image && (await clipStore.addImage(image, collection))) saved++
    }
    Script.exit(Intent.json({ saved, type: "image", table: collection }))
    return
  }

  if (Intent.fileURLsParameter?.length && query.set === undefined && query.runAction === undefined) {
    let textFiles = 0
    let images = 0
    let unsupported = 0
    for (const path of Intent.fileURLsParameter) {
      const mime = FileManager.mimeType(path)
      if (mime.startsWith("image/")) {
        const image = UIImage.fromFile(path)
        if (image && (await clipStore.addImage(image, collection))) images++
        else unsupported++
      } else if (
        mime.startsWith("text/") ||
        ["application/json", "application/xml", "application/javascript"].includes(mime)
      ) {
        try {
          const value = await FileManager.readAsString(path)
          if (await clipStore.addText(value, collection)) textFiles++
        } catch {
          unsupported++
        }
      } else unsupported++
    }
    Script.exit(Intent.json({ saved: textFiles + images, textFiles, images, unsupported, table: collection }))
    return
  }

  const sharedText = Intent.textsParameter?.join("\n") ?? Intent.urlsParameter?.join("\n")
  if (sharedText && query.set === undefined) query.set = sharedText
  if (typeof shortcut === "string" && query.set === undefined) query.set = shortcut

  if (query.set !== undefined) {
    const clip = await clipStore.addText(String(query.set), collection)
    Script.exit(Intent.json({ id: clip?.id ?? null, saved: Boolean(clip) }))
    return
  }
  if (query.get !== undefined) {
    const index = Number(query.get)
    if (!Number.isInteger(index) || index < 0) throw new Error("Clip index out of range")
    const clips = await clipStore.list(collection, "", index + 1)
    const clip = clips[index]
    if (!clip) throw new Error("Clip index out of range")
    if (clip.kind === "image") {
      const image = clipImage(clipStore, clip)
      if (!image) throw new Error("Clip image is unavailable")
      Script.exit(Intent.image(image))
    } else Script.exit(Intent.text(clip.text))
    return
  }
  if (query.delete !== undefined) {
    const index = Number(query.delete)
    if (!Number.isInteger(index) || index < 0) throw new Error("Clip index out of range")
    const clips = await clipStore.list(collection, "", index + 1)
    const clip = clips[index]
    if (!clip) throw new Error("Clip index out of range")
    const image =
      clip.kind === "image" && clip.imagePath ? UIImage.fromFile(clipStore.absolutePath(clip.imagePath)!) : null
    await clipStore.remove(clip.id, true)
    Script.exit(image ? Intent.image(image) : Intent.text(clip.text))
    return
  }
  if (query.runAction) {
    const actionId = String(query.runAction)
    // The Action reads text through the native `Pasteboard`, so the intent's text
    // is put there first; the main app needs the value itself to re-run it.
    const text = query.text !== undefined ? String(query.text) : (sharedText ?? (await Pasteboard.getString()))
    await Pasteboard.setString(text)
    const outcome = await runActionFromHost(actionId, { env: "intent", text })
    if (outcome.openedApp) {
      Script.exit(Intent.text("Opened CAIO to continue the action"))
      return
    }
    const result = outcome.result
    Script.exit(
      typeof result === "object" && result !== null
        ? Intent.json(result as Record<string, any>)
        : Intent.text(result == null ? "" : String(result))
    )
    return
  }
  Script.exit(Intent.text("CAIO requires set, get, delete, or runAction"))
}

void main().catch(error => Script.exit(Intent.text(errorMessage(error))))
