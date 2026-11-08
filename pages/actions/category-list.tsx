/**
 * Category folder list (level 1 of the Actions tab): the pinned All entry, one
 * row per category, and folder reordering. Selecting a row opens its cards.
 */
import {
  Button,
  ContentUnavailableView,
  EditButton,
  EnvironmentValuesReader,
  ForEach,
  HStack,
  List,
  NavigationLink,
  Section,
  Spacer,
  Text,
  useEffect,
  useObservable,
  type VirtualNode
} from "scripting"
import { setCategoryOrder, setLastCategory } from "../../domain/actions/prefs"
import { ColoredGlyphIcon } from "../../lib/colored-glyph-icon"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import type { CategoryRow } from "../../domain/types"
import { allCategory } from "../../domain/actions"

/** Shared folder row face — identical on phone and wide. */
function FolderBody(props: { title: string; count: number; systemName: string; color: string }) {
  const { title, count, systemName, color } = props
  return (
    <HStack spacing={12}>
      <ColoredGlyphIcon systemName={systemName} color={color} />
      <Text>{title}</Text>
      <Spacer />
      <Text foregroundStyle="secondaryLabel">{String(count)}</Text>
    </HStack>
  )
}

/**
 * One row wrapper: same FolderBody; only navigation differs.
 * - push: NavigationLink (phone stack)
 * - select: onTap (wide content column; no List.selection — index-path / i.length bug)
 */
function FolderRow(props: {
  value: string
  title: string
  count: number
  systemName: string
  color: string
  editing: boolean
  mode: "push" | "select"
  onChoose: (value: string) => void
}) {
  const { value, title, count, systemName, color, editing, mode, onChoose } = props
  const body = <FolderBody title={title} count={count} systemName={systemName} color={color} />
  if (mode === "push") {
    return (
      <NavigationLink value={value} disabled={editing}>
        {body}
      </NavigationLink>
    )
  }
  return (
    <HStack contentShape="rect" disabled={editing} onTapGesture={editing ? undefined : () => onChoose(value)}>
      {body}
    </HStack>
  )
}

/**
 * Shared Actions folder list for phone and wide.
 * Same data rows, icons, titles, counts, pinned All, Edit/move reorder, insetGroup List.
 * Parameterized only: toolbar trailing + push vs select navigation.
 */
export function CategoryList(props: {
  categories: CategoryRow[]
  totalCount: number
  onReorder: (orderedNames: string[]) => void
  onImport: () => void
  onCreateCategory: () => void
  navigationDestination?: VirtualNode
  /** Wide: select mode + optional selected id (detail column drives context). */
  selected?: string | null
  onSelect?: (category: string) => void
  /** Extra trailing toolbar items, e.g. the clip picker's Done button. */
  toolbarItems?: VirtualNode[]
}) {
  const {
    categories,
    totalCount,
    onReorder,
    onImport,
    onCreateCategory,
    navigationDestination,
    onSelect,
    toolbarItems = []
  } = props
  const wide = onSelect != null
  const mode: "push" | "select" = wide ? "select" : "push"
  const rows = useObservable<CategoryRow[]>(() => categories)

  useEffect(() => {
    const prev = rows.value
    const same =
      prev.length === categories.length &&
      prev.every((row, index) => {
        const next = categories[index]
        return row.id === next.id && row.name === next.name && row.count === next.count
      })
    if (!same) rows.setValue(categories)
  }, [categories])

  useEffect(() => {
    const persist = (next: CategoryRow[], previous: CategoryRow[]) => {
      if (next.length === 0 || next.length !== previous.length) return
      const names = next.map(row => row.name)
      const before = previous.map(row => row.name)
      if (names.every((name, index) => name === before[index])) return
      setCategoryOrder(names)
      onReorder(names)
    }
    rows.subscribe(persist)
    return () => rows.unsubscribe(persist)
  }, [onReorder])

  const choose = (value: string) => {
    setLastCategory(value)
    onSelect?.(value)
  }

  // The folder-list plus creates a category in both layouts. Import/create-Action
  // stays on the phone toolbar and on the category detail screen.
  const toolbarTrailing = wide
    ? [
        <EnvironmentValuesReader keys={["editMode"]}>
          {env => (
            <Button
              title=""
              systemImage={Icon.add}
              disabled={env.editMode?.isEditing === true}
              action={onCreateCategory}
            />
          )}
        </EnvironmentValuesReader>,
        <EditButton />
      ]
    : [
        <EnvironmentValuesReader keys={["editMode"]}>
          {env => {
            const editing = env.editMode?.isEditing === true
            return (
              <HStack>
                <Button title={t("import")} systemImage={Icon.import} disabled={editing} action={onImport} />
                <Button title="" systemImage={Icon.add} disabled={editing} action={onCreateCategory} />
              </HStack>
            )
          }}
        </EnvironmentValuesReader>,
        <EditButton />
      ]

  return (
    <List
      navigationTitle={t("actions")}
      listStyle="insetGroup"
      {...(wide ? { toolbarTitleDisplayMode: "inline" as const } : { navigationDestination })}
      overlay={
        categories.length === 0 && totalCount === 0 ? (
          <ContentUnavailableView
            title={t("emptyCategories")}
            systemImage="folder"
            description={t("emptyCategoriesHint")}
          />
        ) : undefined
      }
      toolbar={{ topBarTrailing: [...toolbarTrailing, ...toolbarItems] }}
    >
      <Section>
        <EnvironmentValuesReader keys={["editMode"]}>
          {env => {
            const editing = env.editMode?.isEditing === true
            return (
              <FolderRow
                value={allCategory}
                title={t("allActions")}
                count={totalCount}
                systemName="square.grid.2x2.fill"
                color="systemPurple"
                editing={editing}
                mode={mode}
                onChoose={choose}
              />
            )
          }}
        </EnvironmentValuesReader>
      </Section>

      <Section>
        <ForEach
          data={rows}
          editActions="move"
          builder={row => (
            <EnvironmentValuesReader key={row.id} keys={["editMode"]}>
              {env => {
                const editing = env.editMode?.isEditing === true
                return (
                  <FolderRow
                    key={row.id}
                    value={row.name}
                    title={row.name}
                    count={row.count}
                    systemName="folder.fill"
                    color="systemBlue"
                    editing={editing}
                    mode={mode}
                    onChoose={choose}
                  />
                )
              }}
            </EnvironmentValuesReader>
          )}
        />
      </Section>
    </List>
  )
}
