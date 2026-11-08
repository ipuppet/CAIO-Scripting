import { Button, DirectoryBrowserView, Form, Navigation, NavigationStack, Script, Section } from "scripting"
import { clipStore } from "../../domain/clips"
import { t } from "../../lib/i18n"
import { logger } from "../../lib/logger"
import { alertError } from "../../lib/errors"
import { runSelfTests } from "../../lib/self-test"
import { SettingRow } from "./setting-row"

/** Diagnostics + tests: storage access, permissions, self tests and the runtime log. */
export function DiagnosticsSettings() {
  const test = async () => {
    try {
      const passed = await runSelfTests()
      await Dialog.alert({ title: `Self Tests · ${passed.length}`, message: passed.join("\n✓ ") })
    } catch (error) {
      await logger.error("Self tests failed", error)
      await alertError(t("selfTestsFailed"), error)
    }
  }

  const viewLog = () => QuickLook.previewURLs([logger.path])

  const openFileManager = () => {
    void Navigation.present(
      <NavigationStack>
        <DirectoryBrowserView title="CAIO" directoryPath={clipStore.root} />
      </NavigationStack>
    )
  }

  const requestPermissions = () => {
    void Script.requestAccess(["clipboard", "fileSystem"]).then(value => Dialog.alert(value.join(", ")))
  }

  return (
    <Form navigationTitle={t("diagnostics")}>
      <Section>
        <Button action={openFileManager}>
          <SettingRow title={t("fileManager")} systemName="folder.fill" color="#FF9900" />
        </Button>
        <Button action={requestPermissions}>
          <SettingRow title={t("grantPermissions")} systemName="hand.raised.fill" color="#34C759" />
        </Button>
        <Button
          action={() => {
            void test()
          }}
        >
          <SettingRow title={t("runSelfTests")} systemName="checkmark.circle.fill" color="#34C759" />
        </Button>
        <Button action={viewLog}>
          <SettingRow title={t("viewLog")} systemName="doc.text.magnifyingglass" color="#A569BD" />
        </Button>
      </Section>
    </Form>
  )
}
