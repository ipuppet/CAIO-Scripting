import { Button, Form, Navigation, NavigationStack, Section, Text, TextField, Toggle, useState } from "scripting"
import { numericSettingLimits } from "../../domain/clips"
import { getSettings, updateSettings } from "../../domain/settings"
import { t } from "../../lib/i18n"
import { SettingRow } from "./setting-row"
import { askSettingNumber } from "./ask-number"

/** Focusing the field is what raises the system keyboard, hence `autofocus`. */
function KeyboardTrialField() {
  const [text, setText] = useState("")
  return <TextField title={t("tryKeyboardField")} autofocus value={text} onChanged={setText} />
}

export function KeyboardSettings() {
  const [settings, setSettings] = useState(getSettings())
  const change = (patch: Partial<typeof settings>) => setSettings(updateSettings(patch))

  const askFontSize = async () => {
    const number = await askSettingNumber({
      title: t("fontSize"),
      value: settings.keyboardFontSize,
      limits: numericSettingLimits.keyboardFontSize
    })
    if (number !== null) change({ keyboardFontSize: number })
  }

  const askHeight = async () => {
    const number = await askSettingNumber({
      title: t("height"),
      value: settings.keyboardHeight,
      limits: numericSettingLimits.keyboardHeight
    })
    if (number !== null) change({ keyboardHeight: number })
  }

  // A real text field, so the keyboard under test is the one the system will show.
  const tryKeyboard = () => {
    void Navigation.present(
      <NavigationStack>
        <Form navigationTitle={t("tryKeyboard")}>
          <Section footer={<Text>{t("tryKeyboardHint")}</Text>}>
            <KeyboardTrialField />
          </Section>
        </Form>
      </NavigationStack>
    )
  }

  return (
    <Form navigationTitle={t("keyboard")}>
      <Section>
        <Button action={tryKeyboard}>
          <SettingRow title={t("tryKeyboard")} systemName="keyboard" color="#1899c4" />
        </Button>
      </Section>
      <Section>
        <Toggle value={settings.keyboardGrid} onChanged={value => change({ keyboardGrid: value })}>
          <SettingRow title={t("gridLayout")} systemName="rectangle.topthird.inset.filled" color="#A569BD" />
        </Toggle>
        <Button
          action={() => {
            void askFontSize()
          }}
        >
          <SettingRow
            title={t("fontSize")}
            systemName="textformat.size"
            color="#8E8E93"
            value={String(settings.keyboardFontSize)}
          />
        </Button>
      </Section>
      <Section footer={<Text>{t("autoHeightHint")}</Text>}>
        <Toggle value={settings.keyboardAutoHeight} onChanged={value => change({ keyboardAutoHeight: value })}>
          <SettingRow title={t("autoHeight")} systemName="arrow.up.and.down.square" color="#8E8E93" />
        </Toggle>
        <Button
          action={() => {
            void askHeight()
          }}
        >
          <SettingRow
            title={t("height")}
            systemName="arrow.up.and.down"
            color="#8E8E93"
            value={String(settings.keyboardHeight)}
          />
        </Button>
      </Section>
      <Section>
        <Toggle value={settings.haptics} onChanged={value => change({ haptics: value })}>
          <SettingRow title={t("haptics")} systemName="hand.tap" color="#FF8C00" />
        </Toggle>
      </Section>
    </Form>
  )
}
