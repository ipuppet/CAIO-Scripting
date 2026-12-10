/**
 * The surface shared by the keyboard's clip cards, in both grid and list mode.
 *
 * `secondarySystemFill` matches the fill the keyboard uses for its own key caps and action
 * capsules, so the cards read as part of the keyboard instead of as opaque tiles laid over it.
 * It also adapts to light/dark and to Increase Contrast on its own. No shadow: the keyboard's
 * keys are flat, so the cards stay flat too.
 */

import type { Shape, ShapeStyle } from "scripting"

export const clipCardBackground: ShapeStyle = "secondarySystemFill"
export const clipCardShape: Shape = { type: "rect", cornerRadius: 12 }
