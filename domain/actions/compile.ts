import type { ActionContext } from "../types"

/** Compiles an Action file's source into a callable `async function(ctx)`. */
export function compileActionSource(source: string): (ctx: ActionContext) => unknown {
  if (!source.trim()) throw new Error("Action source is empty")
  if (source.length > 1_000_000) throw new Error("Action source is larger than 1 MB")
  const expression = source.trim()
  if (/^async\s+function\s*\(\s*ctx\s*\)/.test(expression) || /^\(?\s*ctx\s*\)?\s*=>/.test(expression)) {
    const candidate = new Function(`"use strict"; return (${expression})`)()
    if (typeof candidate === "function") return candidate as (ctx: ActionContext) => unknown
  }
  const module: { exports: unknown } = { exports: null }
  const exports: { default?: unknown } = {}
  const declaredMain = new Function(
    "module",
    "exports",
    `"use strict";\n${source}\nreturn typeof main === "function" ? main : undefined`
  )(module, exports)
  const candidate =
    typeof module.exports === "function"
      ? module.exports
      : typeof exports.default === "function"
        ? exports.default
        : declaredMain
  if (typeof candidate !== "function") throw new Error("Action must export async function(ctx)")
  return candidate as (ctx: ActionContext) => unknown
}
