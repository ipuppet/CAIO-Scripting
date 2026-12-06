import { Button, Form, Section, Widget, type WidgetFamily } from "scripting"
import { t } from "../../lib/i18n"
import { SettingRow } from "./setting-row"

export function WidgetSettings() {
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
    </Form>
  )
}
