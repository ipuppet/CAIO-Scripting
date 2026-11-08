import { Path } from "scripting"
import { ClipStore } from "../../domain/clips"
import { emitRoute, onRoute } from "../events"
import { removeIfExists } from "../files"
import { runActionSelfTests } from "./actions.test"
import { assert } from "./assert"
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
    let routed = ""
    const stopRoute = onRoute(value => {
      routed = value
    })
    emitRoute("actions")
    assert(routed === "actions", "resume route notification failed")
    stopRoute()
    emitRoute("clips")

    const passed = [
      ...(await runClipSelfTests(store, temporaryArtifacts)),
      ...(await runActionSelfTests(root, store)),
      ...(await runVersionSelfTests()),
      "lifecycle route dispatch"
    ]
    return passed
  } finally {
    for (const path of temporaryArtifacts) await removeIfExists(path)
    await removeIfExists(root)
  }
}
