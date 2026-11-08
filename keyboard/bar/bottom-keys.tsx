import { Button, HStack, Image, Text, type DynamicShapeStyle, type VirtualNode, useState } from "scripting"
import { getSettings } from "../../domain/settings"
import { t } from "../../lib/i18n"
import { readSwitchAfterInsert, writeSwitchAfterInsert } from "../data"

const KEY_HEIGHT = 38
const CAP_BACKGROUND: DynamicShapeStyle = { light: "rgba(118,118,128,0.16)", dark: "rgba(118,118,128,0.32)" }

function Key(props: { width: number | "infinity"; onPress: () => void; children: VirtualNode }) {
  return (
    <Button
      buttonStyle="plain"
      action={props.onPress}
      frame={
        props.width === "infinity"
          ? { maxWidth: "infinity", height: KEY_HEIGHT }
          : { width: props.width, height: KEY_HEIGHT }
      }
    >
      <HStack
        alignment="center"
        spacing={0}
        frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
        background={CAP_BACKGROUND}
        clipShape={{ type: "rect", cornerRadius: 8 }}
      >
        {props.children}
      </HStack>
    </Button>
  )
}

function LockKey(): VirtualNode {
  const [switchAfterInsert, setSwitchAfterInsert] = useState(() => readSwitchAfterInsert())
  return (
    <Key
      width={KEY_HEIGHT}
      onPress={() => {
        if (getSettings().haptics) HapticFeedback.lightImpact()
        const next = !switchAfterInsert
        writeSwitchAfterInsert(next)
        setSwitchAfterInsert(next)
      }}
    >
      <Image systemName={switchAfterInsert ? "lock.open" : "lock.fill"} font="body" />
    </Key>
  )
}

function SpaceKey(): VirtualNode {
  return (
    <Key width="infinity" onPress={() => CustomKeyboard.insertText(" ")}>
      <Text>{t("space")}</Text>
    </Key>
  )
}

function DeleteKey(): VirtualNode {
  return (
    <Key
      width={56}
      onPress={() => {
        if (getSettings().haptics) HapticFeedback.lightImpact()
        CustomKeyboard.deleteBackward()
      }}
    >
      <Image systemName="delete.left" font="body" />
    </Key>
  )
}

/** The return key is labelled with the host's `returnKeyType`, as the system keyboard does. */
function ReturnKey(): VirtualNode {
  const traits = CustomKeyboard.useTraits()
  const labels: Record<CustomKeyboard.TextInputTraits["returnKeyType"], string> = {
    default: "Return",
    go: "Go",
    google: "Google",
    join: "Join",
    next: "Next",
    route: "Route",
    search: "Search",
    send: "Send",
    yahoo: "Yahoo",
    done: "Done",
    emergencyCall: "Emergency Call",
    continue: "Continue"
  }
  return (
    <Key width={82} onPress={() => CustomKeyboard.insertText("\n")}>
      <Text font="caption">{labels[traits.returnKeyType]}</Text>
    </Key>
  )
}

export function KeyboardRow(): VirtualNode {
  return (
    <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
      <LockKey />
      <SpaceKey />
      <DeleteKey />
      <ReturnKey />
    </HStack>
  )
}

/**
 * A pinned action has its own button in the top bar, so the panel is a mode of
 * the data area rather than a third tab competing for the same strip of width.
 * The panel lists every Action; pinning only controls the top-bar row.
 */
