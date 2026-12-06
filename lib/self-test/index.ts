import { Path } from "scripting"
import { ClipStore } from "../../domain/clips"
import { removeIfExists } from "../files"
import { runActionSelfTests } from "./actions.test"
import { runClipSelfTests } from "./clips.test"
import { runVersionSelfTests } from "./version.test"

/**
 * Destructive tests are isolated to a temporary directory. Run manually from
 * Scripting while developing; production App Group data is never touched.
 */
export async function runSelfTests(): Promise<string[]> {
  const root = Path.join(FileManager.temporaryDirectory, `caio-tests-${UUID.string()}`)
  const store = new ClipStore(root, false)
  const temporaryArtifacts: string[] = []
  try {
    const passed = [
      ...(await runClipSelfTests(store, temporaryArtifacts)),
      ...(await runActionSelfTests(root, store)),
      ...(await runVersionSelfTests())
    ]
    return passed
  } finally {
    for (const path of temporaryArtifacts) await removeIfExists(path)
    await removeIfExists(root)
  }
}
