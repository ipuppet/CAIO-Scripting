import { Button, Form, NavigationLink, Section, Toggle, useState } from "scripting"
import { clipStore, numericSettingLimits } from "../../domain/clips"
import { getSettings, updateSettings } from "../../domain/settings"
import { actionStore } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { alertError } from "../../lib/errors"
import { fmt, t } from "../../lib/i18n"
import { TrashPage } from "../clips/trash-page"
import { SettingRow } from "./setting-row"
import { askSettingNumber } from "./ask-number"

/** Settings → Clips: trash, list limits, import/export, and data reset. */
export function ClipsSettings() {
  const [settings, setSettings] = useState(getSettings())
  const change = (patch: Partial<typeof settings>) => setSettings(updateSettings(patch))

  const askMaxLength = async () => {
    const number = await askSettingNumber({
      title: t("maxLength"),
      value: settings.maxTextLength,
      limits: numericSettingLimits.maxTextLength
    })
    if (number !== null) change({ maxTextLength: number })
  }

  const askMaxRecentClips = async () => {
    const number = await askSettingNumber({
      title: t("maxRecentClips"),
      value: settings.maxRecentClips,
      limits: numericSettingLimits.maxRecentClips
    })
    if (number === null) return
    change({ maxRecentClips: number })
    if (settings.autoDeleteOldClips) void clipStore.enforceRetention(number)
  }

  const askTrashRetentionDays = async () => {
    const number = await askSettingNumber({
      title: t("trashRetentionDays"),
      value: settings.trashRetentionDays,
      limits: numericSettingLimits.trashRetentionDays
    })
    if (number !== null) change({ trashRetentionDays: number })
  }

  const askMaxImageDimension = async () => {
    const number = await askSettingNumber({
      title: t("maxImageDimension"),
      value: settings.maxImageDimension,
      limits: numericSettingLimits.maxImageDimension
    })
    if (number !== null) change({ maxImageDimension: number })
  }

  const exportData = async () => {
    const path = await clipStore.exportArchive()
    await ShareSheet.present([path])
  }

  const importData = async () => {
    const paths = await DocumentPicker.pickFiles()
    if (!paths[0]) return
    try {
      const accepted = await Dialog.confirm({ title: t("import"), message: t("replaceCurrentData") })
      if (accepted) {
        const result = await clipStore.importArchive(paths[0])
        await Dialog.alert({
          title: t("importComplete"),
          message: `${result.imported} ${t("clips")}\n${t("backup")}: ${result.backupPath}`
        })
        await actionStore.reload()
        setSettings(getSettings())
      }
    } catch (error) {
      await alertError(t("importFailed"), error)
    } finally {
      DocumentPicker.stopAcessingSecurityScopedResources()
    }
  }

  const clearData = async () => {
    const collections = ["clips", "favorite", "trash"] as const
    const choices = [...collections, "all"] as const
    const index = await Dialog.actionSheet({
      title: t("clearData"),
      actions: choices.map(label => ({ label, destructive: true }))
    })
    const selected = index === null ? undefined : choices[index]
    if (!selected) return
    const accepted = await Dialog.confirm({
      title: t("clearData"),
      message: fmt("clearSelectedConfirm", { count: selected })
    })
    if (!accepted) return
    if (selected === "all") for (const collection of collections) await clipStore.clear(collection)
    else await clipStore.clear(selected)
  }

  return (
    <Form navigationTitle={t("clips")}>
      <Section>
        <NavigationLink destination={<TrashPage />}>
          <SettingRow title={t("trash")} systemName={Icon.delete} color="#FF3B30" />
        </NavigationLink>
      </Section>
      <Section>
        <Toggle value={settings.autoSave} onChanged={value => change({ autoSave: value })}>
          <SettingRow title={t("autoSave")} systemName="square.and.arrow.down.on.square" color="#FF6633" />
        </Toggle>
        <Button
          action={() => {
            void askMaxLength()
          }}
        >
          <SettingRow
            title={t("maxLength")}
            systemName="textformat"
            color="#FFCC66"
            value={String(settings.maxTextLength)}
          />
        </Button>
      </Section>
      <Section>
        <Button
          action={() => {
            void askMaxRecentClips()
          }}
        >
          <SettingRow
            title={t("maxRecentClips")}
            systemName="clock.arrow.circlepath"
            color="#FFCC66"
            value={String(settings.maxRecentClips)}
          />
        </Button>
        <Toggle
          value={settings.autoDeleteOldClips}
          onChanged={value => {
            change({ autoDeleteOldClips: value })
            if (value) void clipStore.enforceRetention()
          }}
        >
          <SettingRow title={t("autoDeleteOldClips")} systemName="trash.slash" color="#FF6633" />
        </Toggle>
        <Button
          action={() => {
            void askTrashRetentionDays()
          }}
        >
          <SettingRow
            title={t("trashRetentionDays")}
            systemName="calendar.badge.clock"
            color="#FF6633"
            value={String(settings.trashRetentionDays)}
          />
        </Button>
        <Button
          action={() => {
            void askMaxImageDimension()
          }}
        >
          <SettingRow
            title={t("maxImageDimension")}
            systemName="photo"
            color="#34C759"
            value={String(settings.maxImageDimension)}
          />
        </Button>
      </Section>
      <Section>
        <Button
          action={() => {
            void exportData()
          }}
        >
          <SettingRow title={t("export")} systemName={Icon.export} color="#8E8E93" />
        </Button>
        <Button
          action={() => {
            void importData()
          }}
        >
          <SettingRow title={t("import")} systemName={Icon.import} color="#FFCC33" />
        </Button>
      </Section>
      <Section>
        <Button
          role="destructive"
          action={() => {
            void clearData()
          }}
        >
          <SettingRow title={t("clearData")} systemName={Icon.delete} color="#FF3B30" />
        </Button>
      </Section>
    </Form>
  )
}
