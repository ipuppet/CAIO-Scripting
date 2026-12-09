import type { ActionDefinition } from "../../types"

/**
 * Built-ins are versioned individually: each one starts at version 1 and only
 * bumps when that Action's own file changes, so the Info sheet shows a
 * meaningful per-Action version instead of one global build number.
 */

/** Built-ins removed from the catalog; the seeder deletes them from existing installs. */
export const retiredBuiltinIds = ["builtin-tokenize", "builtin-b23-clean", "builtin-find-replace"]

/**
 * Built-in Actions are ordinary single-file Actions. Their sources only use the
 * small CAIO context plus Scripting's native APIs, so they double as examples.
 */
export const builtins: ActionDefinition[] = [
  {
    id: "builtin-show-clipboard",
    name: "Show Clipboard",
    description: "Previews the current clipboard text or image.",
    category: "General",
    icon: "doc.text",
    color: "systemOrange",
    needsApp: true,
    version: 1,
    source: `module.exports = async function (ctx) {
  const image = await Pasteboard.getImage()
  if (image) {
    await QuickLook.previewImage(image)
    return image
  }
  const text = (await Pasteboard.getString()) || ""
  await QuickLook.previewText(text)
  return text
}`
  },
  {
    id: "builtin-export-content",
    name: "Export All Content",
    description: "Shares regular and favorite clips as JSON.",
    category: "General",
    icon: "square.and.arrow.up",
    color: "systemOrange",
    needsApp: true,
    version: 1,
    source: `module.exports = async function (ctx) {
  const data = { clips: await ctx.clips("clips"), favorite: await ctx.clips("favorite") }
  await ShareSheet.present([JSON.stringify(data, null, 2)])
  return data
}`
  },
  {
    id: "builtin-clean-clipboard",
    name: "Clean Clipboard",
    description: "Clears the system clipboard.",
    category: "General",
    icon: "trash",
    color: "systemRed",
    needsApp: false,
    version: 1,
    source: `module.exports = async function () {
  await Pasteboard.setString("")
  return ""
}`
  },
  {
    id: "builtin-open-url",
    name: "Open URL",
    description: "Finds URLs in the current text and opens them.",
    category: "Clipboard",
    icon: "link",
    color: "systemBlue",
    needsApp: true,
    version: 1,
    source: `module.exports = async function (ctx) {
  const urls = ((await Pasteboard.getString()) || "").match(/\\b[a-z][a-z0-9+.-]*:\\/\\/[^\\s]+/gi) || []
  if (urls.length === 0) throw new Error("No URL found")
  for (const url of urls) await Safari.openURL(url)
  return urls
}`
  },
  {
    id: "builtin-trim",
    name: "Trim Whitespace",
    description: "Trims surrounding whitespace and updates the current content.",
    category: "Clipboard",
    icon: "text.alignleft",
    color: "systemTeal",
    needsApp: false,
    version: 1,
    source: `module.exports = async function (ctx) {
  const value = ((await Pasteboard.getString()) || "").trim()
  await ctx.update(value)
  await Pasteboard.setString(value)
  return value
}`
  },
  {
    id: "builtin-translate",
    name: "Translate",
    description: "Translates Chinese text to English and other text to Simplified Chinese.",
    category: "Clipboard",
    icon: "globe",
    color: "systemBlue",
    needsApp: true,
    version: 1,
    source: `module.exports = async function (ctx) {
  const text = CustomKeyboard.selectedText || (await Pasteboard.getString()) || ""
  if (!text.trim()) throw new Error("Nothing to translate")
  const chinese = (text.match(/[\\u4e00-\\u9fff]/g) || []).length
  const english = (text.match(/[a-z]/gi) || []).length
  const target = chinese > english ? "en" : "zh-CN"
  const endpoint = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + target + "&dt=t&q=" + encodeURIComponent(text)
  const response = await fetch(endpoint)
  if (!response.ok) throw new Error("HTTP " + response.status)
  const data = await response.json()
  const value = data[0].map(part => part[0]).join("")
  await QuickLook.previewText(value)
  return value
}`
  },
  {
    id: "builtin-raw-github",
    name: "GitHub Raw URL",
    description: "Converts between GitHub blob and raw-content URLs.",
    category: "Clipboard",
    icon: "chevron.left.forwardslash.chevron.right",
    color: "systemGray",
    needsApp: false,
    version: 1,
    source: `module.exports = async function (ctx) {
  let url = ((await Pasteboard.getString()) || "").trim()
  if (url.includes("raw.githubusercontent.com")) {
    const parts = new URL(url).pathname.split("/").filter(Boolean)
    url = "https://github.com/" + parts[0] + "/" + parts[1] + "/blob/" + parts.slice(2).join("/")
  } else if (url.includes("github.com")) {
    url = url.replace("github.com", "raw.githubusercontent.com").replace("/blob/", "/").replace(/[?&]raw=true/, "")
  } else throw new Error("No GitHub URL found")
  await Pasteboard.setString(url)
  await ctx.update(url)
  return url
}`
  },
  {
    id: "builtin-json-format",
    name: "Format JSON",
    description: "Formats JSON with two-space indentation.",
    category: "Clipboard",
    icon: "curlybraces",
    color: "systemIndigo",
    needsApp: false,
    version: 1,
    source: `module.exports = async function (ctx) {
  const value = JSON.stringify(JSON.parse((await Pasteboard.getString()) || "null"), null, 2)
  await ctx.update(value)
  return value
}`
  },
  {
    id: "builtin-paste",
    name: "Paste",
    description: "Pastes clipboard text into the current editor or keyboard context.",
    category: "General",
    icon: "doc.on.clipboard",
    color: "systemRed",
    needsApp: false,
    version: 1,
    source: `module.exports = async function (ctx) {
  const value = await Pasteboard.getString()
  if (value) await ctx.update(value)
  return value
}`
  }
]
