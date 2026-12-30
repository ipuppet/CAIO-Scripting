import {
  Button,
  ContentUnavailableView,
  Form,
  HStack,
  NavigationLink,
  NavigationStack,
  Script,
  Section,
  Spacer,
  Text,
  type VirtualNode
} from "scripting"
import { t } from "../../lib/i18n"
import { versionLabel } from "../../lib/version"
import { ActionsSettings } from "./actions-settings"
import { ClipsSettings } from "./clips-settings"
import { DiagnosticsSettings } from "./diagnostics-settings"
import { KeyboardSettings } from "./keyboard-settings"
import { SettingRow } from "./setting-row"
import { WidgetSettings } from "./widget-settings"

type SettingsPane = "actions" | "clips" | "keyboard" | "widget" | "diagnostics"

export function SettingsRoot(props: { split: boolean; selection?: Observable<string | null> }) {
  const { split, selection } = props

  const link = (pane: SettingsPane, title: string, systemName: string, color: string, destination: VirtualNode) => {
    if (split) {
      return (
        <HStack
          contentShape="rect"
          onTapGesture={() => {
            selection?.setValue(pane)
          }}
        >
          <SettingRow title={title} systemName={systemName} color={color} />
        </HStack>
      )
    }
    return (
      <NavigationLink destination={destination}>
        <SettingRow title={title} systemName={systemName} color={color} />
      </NavigationLink>
    )
  }

  const version = versionLabel(Script.metadata.version)

  return (
    <Form navigationTitle={t("settings")} {...(split ? { toolbarTitleDisplayMode: "inline" as const } : {})}>
      <Section header={<Text>{t("general")}</Text>}>
        {link("clips", t("clips"), "doc.on.clipboard.fill", "#FFCC66", <ClipsSettings />)}
        {link("actions", t("actions"), "bolt.fill", "#FF9500", <ActionsSettings />)}
        {link("keyboard", t("keyboard"), "keyboard", "#a2a5a6", <KeyboardSettings />)}
        {link("widget", t("widget"), "rectangle.3.offgrid.fill", "#1899c4", <WidgetSettings />)}
      </Section>

      <Section>
        {link("diagnostics", t("diagnostics"), "wrench.and.screwdriver", "#8E8E93", <DiagnosticsSettings />)}
      </Section>

      {Script.supportsMinimization() ? (
        <Section footer={<Text>{t("minimizeScriptHint")}</Text>}>
          <Button
            action={() => {
              void Script.minimize()
            }}
          >
            <SettingRow title={t("minimizeScript")} systemName="arrow.down.right.and.arrow.up.left" color="#FF9500" />
          </Button>
        </Section>
      ) : null}

      <Section>
        <Button
          role="destructive"
          action={() => {
            void (async () => {
              const confirmed = await Dialog.confirm({
                title: t("closeScript"),
                message: t("closeScriptConfirm")
              })
              if (confirmed) Script.exit()
            })()
          }}
        >
          <SettingRow title={t("closeScript")} systemName="power" color="#FF3B30" />
        </Button>
      </Section>

      <Section
        header={<Text>{t("about")}</Text>}
        footer={
          <HStack>
            <Spacer />
            <Text font="footnote" foregroundStyle="secondaryLabel">
              {version}
            </Text>
            <Spacer />
          </HStack>
        }
      >
        <Button
          action={() => {
            void Safari.openURL("https://github.com/ipuppet/CAIO-Scripting")
          }}
        >
          <SettingRow
            title="GitHub"
            systemName="chevron.left.forwardslash.chevron.right"
            color="#000000"
            value="ipuppet/CAIO-Scripting"
          />
        </Button>
        <Button
          action={() => {
            void Safari.openURL("https://blog.samuelwei.dev")
          }}
        >
          <SettingRow title="ipuppet" systemName="person.fill" color="#FF9900" value="blog.samuelwei.dev" />
        </Button>
      </Section>
    </Form>
  )
}

export function SettingsDetail({ pane }: { pane: string | null }) {
  if (!pane) {
    return <ContentUnavailableView title={t("selectSetting")} systemImage="gear" description={t("selectSettingHint")} />
  }
  const body =
    pane === "actions" ? (
      <ActionsSettings />
    ) : pane === "clips" ? (
      <ClipsSettings />
    ) : pane === "keyboard" ? (
      <KeyboardSettings />
    ) : pane === "widget" ? (
      <WidgetSettings />
    ) : pane === "diagnostics" ? (
      <DiagnosticsSettings />
    ) : (
      <ContentUnavailableView title={t("settings")} systemImage="gear" />
    )
  return <NavigationStack>{body}</NavigationStack>
}

/** Phone: NavigationStack with Back on secondary pages. */
export function SettingsPage() {
  return (
    <NavigationStack>
      <SettingsRoot split={false} />
    </NavigationStack>
  )
}
