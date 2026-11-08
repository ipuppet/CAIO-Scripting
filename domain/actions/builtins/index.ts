import type { ActionDefinition } from "../../types"

/**
 * Bumping this rewrites every built-in Action file on the next launch. 7 moved
 * the built-ins off the context's dialog/cache/text wrappers onto Scripting's
 * native APIs, so earlier copies must be replaced.
 */
export const builtinVersion = 7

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
    version: builtinVersion,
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
    version: builtinVersion,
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
    category: "Clipboard",
    icon: "trash",
    color: "systemRed",
    needsApp: false,
    version: builtinVersion,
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
    version: builtinVersion,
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
    version: builtinVersion,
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
    version: builtinVersion,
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
    id: "builtin-b23-clean",
    name: "Clean Bilibili URL",
    description: "Expands b23.tv links and removes tracking parameters.",
    category: "Clipboard",
    icon: "link.badge.plus",
    color: "systemPink",
    needsApp: false,
    version: builtinVersion,
    source: `module.exports = async function (ctx) {
  let output = (await Pasteboard.getString()) || ""
  const urls = output.match(/https?:\\/\\/[^\\s]+/g) || []
  if (urls.length === 0) throw new Error("No URL found")
  for (const original of urls) {
    if (!/b23\\.tv|bilibili\\.com/.test(original)) continue
    const response = await fetch(original, { redirect: "follow" })
    const clean = response.url.replace(/[?#].*$/, "")
    output = output.replace(original, clean)
  }
  await ctx.update(output)
  await Pasteboard.setString(output)
  return output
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
    version: builtinVersion,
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
    id: "builtin-tokenize",
    name: "Tokenize",
    description: "Segments the current text into words.",
    category: "Clipboard",
    icon: "text.word.spacing",
    color: "systemCyan",
    needsApp: true,
    version: builtinVersion,
    source: `module.exports = async function (ctx) {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" })
  const text = CustomKeyboard.selectedText || (await Pasteboard.getString()) || ""
  const value = Array.from(segmenter.segment(text), part => part.segment).join(" | ")
  await QuickLook.previewText(value)
  await Pasteboard.setString(value)
  return value
}`
  },
  {
    id: "builtin-json-format",
    name: "Format JSON",
    description: "Formats JSON with two-space indentation.",
    category: "Editor",
    icon: "curlybraces",
    color: "systemIndigo",
    needsApp: false,
    version: builtinVersion,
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
    category: "Editor",
    icon: "doc.on.clipboard",
    color: "systemRed",
    needsApp: false,
    version: builtinVersion,
    source: `module.exports = async function (ctx) {
  const value = await Pasteboard.getString()
  if (value) await ctx.update(value)
  return value
}`
  },
  {
    id: "builtin-find-replace",
    name: "Find and Replace",
    description: "Replaces every occurrence of one text with another.",
    category: "Editor",
    icon: "character.cursor.ibeam",
    color: "systemOrange",
    needsApp: true,
    version: builtinVersion,
    source: `module.exports = async function (ctx) {
  const text = (await Pasteboard.getString()) || ""
  const find = await Dialog.prompt({ title: "Find", message: "Text to replace in the clipboard" })
  if (!find) return
  const replacement = await Dialog.prompt({ title: "Replace with", message: find, defaultValue: "" })
  if (replacement == null) return
  const value = text.split(find).join(replacement)
  await ctx.update(value)
  return value
}`
  }
]
