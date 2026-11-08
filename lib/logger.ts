import { Path } from "scripting"
import { appRoot } from "./paths"

const directory = appRoot
const path = Path.join(directory, "CAIO.log")
const rotatedPath = Path.join(directory, "CAIO.log.1")
const maxLogSize = 1_000_000

FileManager.createDirectorySync(directory, true)
try {
  if (FileManager.existsSync(path) && FileManager.statSync(path).size > maxLogSize) {
    if (FileManager.existsSync(rotatedPath)) FileManager.removeSync(rotatedPath)
    FileManager.renameSync(path, rotatedPath)
    FileManager.writeAsStringSync(path, "")
  }
} catch {
  // App, keyboard and widget processes may rotate at the same time; a lost log
  // line is preferable to breaking the import.
}
if (!FileManager.existsSync(path)) FileManager.writeAsStringSync(path, "")

function serialize(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}\n${value.stack ?? ""}`
  if (typeof value === "string") return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export const logger = {
  path,
  async write(level: "INFO" | "WARN" | "ERROR", message: string, detail?: unknown): Promise<void> {
    const line = `${new Date().toISOString()} [${level}] ${message}${detail === undefined ? "" : ` ${serialize(detail)}`}\n`
    try {
      await FileManager.appendText(path, line)
    } catch (error) {
      // Logging must never turn a successful operation into a failure.
      console.error("Unable to write CAIO log", error)
    }
  },
  info(message: string, detail?: unknown) {
    console.log(message, detail ?? "")
    return this.write("INFO", message, detail)
  },
  warn(message: string, detail?: unknown) {
    console.warn(message, detail ?? "")
    return this.write("WARN", message, detail)
  },
  error(message: string, detail?: unknown) {
    console.error(message, detail ?? "")
    return this.write("ERROR", message, detail)
  }
}
