import { Button, Group, Menu, Section } from "scripting"
import type { Action } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { deleteAction, editFile, exportAction, presentActionInfo, runAction, togglePinned } from "./action-commands"

export interface ActionMenuHandlers {
  action: Action
  onRun: () => void
  onEditFile: () => void
  onShowInfo: () => void
  onTogglePinned: () => void
  onExport: () => void
  onReload: () => void
}

/**
 * Builds the full handler set for an action from nothing but the action and its
 * reload callback. Every surface that offers the action menu — the category
 * cards and the search rows — used to repeat this mapping verbatim.
 */
export function actionMenuHandlers(options: {
  action: Action
  onReload: () => Promise<void>
  /** Overrides what "Run" means; defaults to running with `env: "app"`. */
  onRun?: () => void
}): ActionMenuHandlers {
  const { action, onReload, onRun } = options
  return {
    action,
    onRun:
      onRun ??
      (() => {
        void runAction(action)
      }),
    onEditFile: () => {
      void editFile(action, onReload)
    },
    onShowInfo: () => {
      void presentActionInfo(action, { onDelete: () => deleteAction(action, onReload) })
    },
    onTogglePinned: () => {
      void togglePinned(action, onReload)
    },
    onExport: () => {
      void exportAction(action)
    },
    onReload: () => {
      void onReload()
    }
  }
}

/** Icon-only Run / ellipsis — shared by ActionCard and Search action rows. */
export function actionQuickControls(props: ActionMenuHandlers) {
  const { onRun } = props
  return (
    <>
      <Button title="" systemImage={Icon.run} buttonStyle="borderless" action={onRun} />
      <Menu title="" systemImage={Icon.more} buttonStyle="borderless">
        {actionMenuItems(props)}
      </Menu>
    </>
  )
}

/** Shared sectioned menu for long-press contextMenu and ellipsis Menu. */
export function actionMenuItems(props: ActionMenuHandlers) {
  const { action, onRun, onEditFile, onTogglePinned, onExport, onReload } = props
  return (
    <Group>
      <Section>
        <Button title={t("run")} systemImage={Icon.run} action={onRun} />
      </Section>
      <Section>
        <Button title={t("editFile")} systemImage="doc.text" action={onEditFile} />
      </Section>
      <Section>
        <Button
          title={action.pinned ? t("unpinKeyboard") : t("pinKeyboard")}
          systemImage={action.pinned ? "pin.slash" : "pin"}
          action={onTogglePinned}
        />
        <Button title={t("export")} systemImage={Icon.export} action={onExport} />
      </Section>
      <Section>
        <Button
          title={t("delete")}
          role="destructive"
          systemImage={Icon.delete}
          action={() => {
            void deleteAction(action, onReload)
          }}
        />
      </Section>
    </Group>
  )
}
