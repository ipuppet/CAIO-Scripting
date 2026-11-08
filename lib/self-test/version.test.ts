import { Script } from "scripting"
import { isUnreleasedVersion, parseVersion, versionLabel } from "../version"
import { assert } from "./assert"

/**
 * Guards the "not released yet, so 0.x" rule. `Script.metadata.version` is
 * whatever the running manifest says, so this fails on the same value the About
 * footer shows — a `1.x` footer therefore fails the self-test rather than
 * shipping quietly.
 */
export async function runVersionSelfTests(): Promise<string[]> {
  assert(parseVersion("0.0.1")?.patch === 1, "version parser rejected a plain 0.x.y value")
  assert(parseVersion("1.5.1") !== null, "version parser rejected a 1.x value")
  assert(isUnreleasedVersion("0.12.3"), "0.x was not recognised as unreleased")
  assert(!isUnreleasedVersion("1.0.0"), "1.x was accepted as an unreleased version")
  assert(!isUnreleasedVersion("1.5.1"), "a released-looking manifest version was accepted")
  assert(!isUnreleasedVersion("0.1"), "an incomplete version was accepted")
  assert(!isUnreleasedVersion("v0.1.0"), "a prefixed version was accepted")
  assert(versionLabel("0.0.1") === "CAIO 0.0.1", "the About footer dropped the CAIO prefix")

  const current = Script.metadata.version
  assert(
    isUnreleasedVersion(current),
    `CAIO is not released, so its version must stay 0.x, but script.json says "${current}"`
  )
  return ["version 0.x rule"]
}
