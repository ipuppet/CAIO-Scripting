import { Button, Form, Section, Widget, type WidgetFamily, useState } from "scripting"
import { getSettings, updateSettings } from "../../domain/settings"
import { t } from "../../lib/i18n"
import { SettingRow } from "./setting-row"

export function WidgetSettings() {
  const [settings, setSettings] = useState(getSettings())
  const change = (patch: Partial<typeof settings>) => setSettings(updateSettings(patch))

  const previewWidget = async () => {
    const families: WidgetFamily[] = [
      "systemSmall",
      "systemMedium",
      "systemLarge",
      "accessoryCircular",
      "accessoryRectangular",
      "accessoryInline"
    ]
    const index = await Dialog.actionSheet({ title: t("widgetFamily"), actions: families.map(label => ({ label })) })
    const family = index === null ? undefined : families[index]
    if (family) await Widget.preview({ family })
  }

  const tapValues: Array<typeof settings.widgetSmallTap> = ["add", "actions", "clips"]
  const tapLabel = (value: typeof settings.widgetSmallTap) =>
    value === "add" ? t("add") : value === "actions" ? t("actions") : t("clips")

  const chooseWidgetTap = async () => {
    const labels = tapValues.map(tapLabel)
    const index = await Dialog.actionSheet({ title: t("tapAction"), actions: labels.map(label => ({ label })) })
    if (index !== null && tapValues[index]) change({ widgetSmallTap: tapValues[index] })
  }

  return (
    <Form navigationTitle={t("widget")}>
      <Section>
        <Button
          action={() => {
            void previewWidget()
          }}
        >
          <SettingRow title={t("previewWidget")} systemName="rectangle.3.offgrid.fill" color="#1899c4" />
        </Button>
      </Section>
      <Section>
        <Button
          action={() => {
            void chooseWidgetTap()
          }}
        >
          <SettingRow
            title={t("tapAction")}
            systemName="link"
            color="#8E8E93"
            value={tapLabel(settings.widgetSmallTap)}
          />
        </Button>
      </Section>
    </Form>
  )
}
