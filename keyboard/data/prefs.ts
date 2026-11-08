/**
 * Keyboard-only preferences, stored under their own keys instead of inside
 * `CAIOSettings`. The bottom bar owns these modes, so mixing them into the
 * shared settings record would let the app and the keyboard extension write the
 * same preference for different reasons.
 */

import { readStored, writeStored } from "../../lib/persistent"

const switchAfterInsertKey = "caio.keyboard.switchAfterInsert.v1"

/** When true an insert hands off to the next keyboard; false keeps CAIO up. */
export function readSwitchAfterInsert(): boolean {
  return readStored<boolean>(switchAfterInsertKey) === true
}

export function writeSwitchAfterInsert(value: boolean): void {
  writeStored(switchAfterInsertKey, value)
}
