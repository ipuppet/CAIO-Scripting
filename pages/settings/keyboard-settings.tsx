import {
  Button,
  Form,
  HStack,
  Navigation,
  NavigationStack,
  Section,
  Slider,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
  useEffect,
  useState,
  type VirtualNode
} from "scripting"
import { numericSettingLimits, parseSettingNumber } from "../../domain/clips"
import {
  clearKeyboardHeightEditing,
  markKeyboardHeightEditing
} from "../../domain/keyboard-height-editing"
import { getSettings, updateSettings } from "../../domain/settings"
import { t } from "../../lib/i18n"
import { SettingRow } from "./setting-row"
import { askSettingNumber } from "./ask-number"

/** Focusing the field is what raises the system keyboard, hence `autofocus`. */
function KeyboardTrialField() {
  const [text, setText] = useState("")
  return <TextField title={t("tryKeyboardField")} autofocus value={text} onChanged={setText} />
}

/**
 * Height adjustment sheet: the slider sets the height coarsely, the number above it shows the
 * current value, and tapping that number focuses it for an exact value. Opening the sheet focuses
 * the field, so the keyboard comes up with the slider.
 */
function KeyboardHeightEditor(props: { onDone: () => void }): VirtualNode {
  const limits = numericSettingLimits.keyboardHeight
  const initial = getSettings().keyboardHeight
  const [height, setHeight] = useState(initial)
  const [text, setText] = useState(String(initial))

  const applyHeight = (value: number) => {
    const next = Math.min(limits.maximum, Math.max(limits.minimum, Math.round(value)))
    setHeight(next)
    setText(String(next))
    updateSettings({ keyboardHeight: next })
  }
  const changeText = (value: string) => {
    setText(value)
    const parsed = parseSettingNumber(value, limits)
    if (parsed === null) return
    setHeight(parsed)
    updateSettings({ keyboardHeight: parsed })
  }
  // A partial or out-of-range entry is not applied; restore the field to the height in effect.
  const restoreText = () => setText(String(height))

  // Keep the keyboard's fast-poll lease alive only while this sheet is open.
  useEffect(() => {
    markKeyboardHeightEditing()
    const timer = setInterval(markKeyboardHeightEditing, 1000)
    return () => {
      clearInterval(timer)
      clearKeyboardHeightEditing()
    }
  }, [])

  return (
    <VStack spacing={20} padding={{ horizontal: 20, top: 16, bottom: 24 }} frame={{ maxWidth: "infinity" }}>
      <HStack>
        <Text font="headline">{t("height")}</Text>
        <Spacer />
        <Button title={t("done")} action={props.onDone} />
      </HStack>
      <TextField
        title={t("height")}
        value={text}
        onChanged={changeText}
        onBlur={restoreText}
        onSubmit={restoreText}
        autofocus
        keyboardType="numberPad"
        textFieldStyle="plain"
        font="title"
        multilineTextAlignment="center"
        frame={{ maxWidth: "infinity" }}
      />
      <Slider min={limits.minimum} max={limits.maximum} step={1} value={height} onChanged={applyHeight} />
    </VStack>
  )
}

export function KeyboardSettings() {
  const [settings, setSettings] = useState(getSettings())
  const [editingHeight, setEditingHeight] = useState(false)
  const change = (patch: Partial<typeof settings>) => setSettings(updateSettings(patch))

  const askFontSize = async () => {
    const number = await askSettingNumber({
      title: t("fontSize"),
      value: settings.keyboardFontSize,
      limits: numericSettingLimits.keyboardFontSize
    })
    if (number !== null) change({ keyboardFontSize: number })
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
    <Form
      navigationTitle={t("keyboard")}
      sheet={{
        isPresented: editingHeight,
        onChanged: setEditingHeight,
        content: <KeyboardHeightEditor onDone={() => setEditingHeight(false)} />
      }}
    >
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
      <Section>
        <Button action={() => setEditingHeight(true)}>
          <SettingRow title={t("height")} systemName="arrow.up.and.down" color="#8E8E93" />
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
