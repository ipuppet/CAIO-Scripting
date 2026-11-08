import { ClipStore, clipStore } from "./store"
import {
  clipImage,
  collectOrphanedFilesQuietly,
  copyClip,
  numericSettingLimits,
  parseSettingNumber,
  type NumericSettingLimits
} from "./operations"

// Explicit import+export: Scripting's CJS loader can leave `export { x } from`
// re-exports undefined when the barrel is loaded from another entry point.
export { ClipStore, clipStore }
export {
  clipImage,
  collectOrphanedFilesQuietly,
  copyClip,
  numericSettingLimits,
  parseSettingNumber,
  type NumericSettingLimits
}
