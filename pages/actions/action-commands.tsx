/**
 * Imperative user actions on a single Action: run, edit, pin, export, delete,
 * import and folder creation. Every one of them ends by calling back into the
 * host's `reload`, so the menus can be built from a handler set.
 */
import {
  Button,
  EnvironmentValuesReader,
  Markdown,
  Navigation,
  NavigationStack,
  ScrollView,
  Spacer,
  Text,
  VStack
} from "scripting"
import { getActionRuntime, actionStore, parseActionFile, serializeActionFile, type Action } from "../../domain/actions"
import { addCreatedCategory } from "../../domain/actions/prefs"
import { allCategory } from "../../domain/actions"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { alertError } from "../../lib/errors"
import { logger } from "../../lib/logger"

function ActionInfoSheet({ action, onDelete }: { action: Action; onDelete?: () => Promise<boolean> }) {
  return (
    <EnvironmentValuesReader keys={["dismiss"]}>
      {env => {
        const remove = async () => {
          if (!onDelete) return
          try {
            if (await onDelete()) env.dismiss()
          } catch (error) {
            await alertError(t("actionFailed"), error)
          }
        }

        return (
          <NavigationStack>
            <ScrollView navigationTitle={action.name} toolbarTitleDisplayMode="inline" padding>
              <VStack alignment="leading" spacing={12} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <VStack
                  alignment="leading"
                  padding={{ horizontal: 14, vertical: 12 }}
                  frame={{ maxWidth: "infinity", alignment: "leading" }}
                  background="secondarySystemBackground"
                  clipShape={{ type: "rect", cornerRadius: 12 }}
                >
                  <Markdown
                    content={action.description.trim() || t("noDescription")}
                    theme="basic"
                    useDefaultHighlighterTheme
                    scrollable={false}
                    frame={{ maxWidth: "infinity", alignment: "leading" }}
                  />
                </VStack>
                <Text font="footnote" foregroundStyle="secondaryLabel">
                  {`v${action.version} · ${action.category}`}
                </Text>
                <Text font="footnote" foregroundStyle="secondaryLabel">
                  {`${t("needsApp")}: ${action.needsApp ? "✓" : "—"}`}
                </Text>
                {onDelete ? (
                  <>
                    <Spacer minLength={24} />
                    <Button
                      title={t("delete")}
                      systemImage={Icon.delete}
                      role="destructive"
                      action={() => {
                        void remove()
                      }}
                    />
                  </>
                ) : null}
              </VStack>
            </ScrollView>
          </NavigationStack>
        )
      }}
    </EnvironmentValuesReader>
  )
}

/** Read-only sheet: description plus the metadata that hosts and imports rely on. */
export async function presentActionInfo(action: Action, options: { onDelete?: () => Promise<boolean> } = {}) {
  await Navigation.present({
    element: <ActionInfoSheet action={action} onDelete={options.onDelete} />,
    modalPresentationStyle: "pageSheet"
  })
}

export async function runAction(action: Action): Promise<void> {
  try {
    await getActionRuntime().run(action.id, { env: "app" })
  } catch (error) {
    await logger.error(`CAIO run action failed ${action.id}`, error)
    await alertError(t("actionFailed"), error)
  }
}

/**
 * Opens `initialContent` in the code editor, then applies what the user saved.
 * The two edit entries below differ only in what they serialize in and how the
 * edited text is parsed back, so that is all they supply.
 */
async function editActionFile(
  action: Action,
  initialContent: string,
  title: string,
  apply: (content: string) => Promise<void>,
  reload: () => Promise<void>
): Promise<void> {
  const controller = new EditorController({ content: initialContent, ext: "js", readOnly: false })
  await controller.present({ navigationTitle: title, scriptName: action.name })
  const content = controller.content
  controller.dispose()
  try {
    await apply(content)
    await reload()
  } catch (error) {
    await alertError(t("actionFailed"), error)
  }
}

/** Edits the executable source of an action. */
export async function editSource(action: Action, reload: () => Promise<void>): Promise<void> {
  await editActionFile(
    action,
    action.source,
    action.name,
    async source => {
      await actionStore.save({ ...action, source })
      action.source = source
    },
    reload
  )
}

/** Edits the complete `.js` file: header comments and executable source together. */
export async function editFile(action: Action, reload: () => Promise<void>): Promise<void> {
  await editActionFile(
    action,
    serializeActionFile(action),
    t("editFile"),
    async content => {
      const draft = parseActionFile(content, action.name)
      await actionStore.save({ ...action, ...draft })
    },
    reload
  )
}

export async function deleteAction(action: Action, reload: () => void | Promise<void>): Promise<boolean> {
  const confirmed = await Dialog.confirm({ title: t("delete"), message: action.name })
  if (!confirmed) return false
  await actionStore.remove(action.id)
  await reload()
  return true
}

export async function togglePinned(action: Action, reload: () => Promise<void>): Promise<void> {
  await actionStore.setPinned(action.id, !action.pinned)
  await reload()
}

/** Creates an empty category folder, so it is visible before it has any Actions. */
export async function createCategory(reload: () => Promise<void>): Promise<void> {
  const name = await Dialog.prompt({ title: t("newCategory"), placeholder: t("category") })
  const trimmed = name?.trim()
  if (!trimmed || trimmed === allCategory || /[\r\n]/.test(trimmed)) return
  addCreatedCategory(trimmed)
  await reload()
}

export async function importAction(reload: () => Promise<void>): Promise<void> {
  const paths = await DocumentPicker.pickFiles({ types: ["public.source-code", "public.plain-text"] })
  if (!paths[0]) return
  try {
    const draft = await actionStore.inspectImport(paths[0])
    const details = [
      t("actionTrust"),
      "",
      draft.description.trim() || t("noDescription"),
      "",
      `${t("category")}: ${draft.category}`,
      `${t("needsApp")}: ${draft.needsApp ? "✓" : "—"}`
    ]
    const accepted = await Dialog.confirm({
      title: `${t("import")}: ${draft.name}`,
      message: details.join("\n")
    })
    if (accepted) {
      await actionStore.install(draft)
      await reload()
    }
  } catch (error) {
    await alertError(t("importFailed"), error)
  } finally {
    DocumentPicker.stopAcessingSecurityScopedResources()
  }
}

export async function exportAction(action: Action): Promise<void> {
  const path = await actionStore.export(action.id)
  await ShareSheet.present([path])
}
