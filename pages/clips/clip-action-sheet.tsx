import { Button, Navigation } from "scripting"
import type { Action } from "../../domain/actions"
import { t } from "../../lib/i18n"
import { ActionStackView } from "../actions/action-page"

/** Sheet content: the Actions UI itself, with every card tap turned into a pick. */
function ClipActionPicker(props: { onPick: (action: Action) => void }) {
  const dismiss = Navigation.useDismiss()
  return (
    <ActionStackView
      onPick={action => {
        props.onPick(action)
        dismiss()
      }}
      toolbarItems={[<Button key="done" title={t("done")} action={() => dismiss()} />]}
    />
  )
}

/**
 * Presents the clip Action picker and resolves with the Action the user tapped,
 * or null when the sheet was dismissed without one.
 *
 * The picker is not a lookalike of the Actions tab — it *is* the Actions tab,
 * `<ActionStackView>` in a sheet, so it opens on the folder list, honours the
 * folder the user left open, and (wide) shows the same two-column list + grid.
 * Only the card tap is redirected: here it picks instead of editing. Resolving after dismissal rather than on tap is what
 * lets the caller run an Action that opens UI of its own.
 */
export async function pickClipAction(): Promise<Action | null> {
  let picked: Action | null = null
  await Navigation.present({
    element: (
      <ClipActionPicker
        onPick={action => {
          picked = action
        }}
      />
    ),
    modalPresentationStyle: "pageSheet"
  })
  return picked
}
