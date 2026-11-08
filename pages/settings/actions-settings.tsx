import { Button, Form, Section } from "scripting"
import { actionStore } from "../../domain/actions"
import { clearDeletedBuiltinIds } from "../../domain/actions/prefs"
import { emitActionsChanged } from "../../lib/events"
import { t } from "../../lib/i18n"
import { SettingRow } from "./setting-row"

export function ActionsSettings() {
  const restoreBuiltins = () => {
    void (async () => {
      clearDeletedBuiltinIds()
      await actionStore.reload()
      emitActionsChanged()
      await Dialog.alert(t("builtinsRestored"))
    })()
  }

  return (
    <Form navigationTitle={t("actions")}>
      <Section>
        <Button action={restoreBuiltins}>
          <SettingRow title={t("restoreBuiltins")} systemName="arrow.counterclockwise" color="#8E8E93" />
        </Button>
      </Section>
    </Form>
  )
}
