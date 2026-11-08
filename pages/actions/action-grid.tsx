/**
 * Category content (level 2): the action-card grid of one folder, or All Actions
 * grouped by category. Reorderable through the native drag container.
 */
import {
  Button,
  ContentUnavailableView,
  ForEach,
  HStack,
  LazyVGrid,
  ScrollView,
  Text,
  VStack,
  useEffect,
  useObservable,
  useState,
  type CommonViewProps
} from "scripting"
import { actionStore, type Action } from "../../domain/actions"
import { orderedCategories, setLastCategory } from "../../domain/actions/prefs"
import { Icon } from "../../lib/icons"
import { actionMenuHandlers } from "./action-menu"
import { t } from "../../lib/i18n"
import { logger } from "../../lib/logger"
import { ActionCard } from "./action-card"
import { allCategory } from "../../domain/actions"
import {
  insetGroupedCardGap,
  insetGroupedHeaderToContent,
  insetGroupedListPadY,
  insetGroupedMargin,
  insetGroupedRowPadX,
  insetGroupedSectionGap
} from "../../lib/inset-grouped"
import { editSource, importAction } from "./action-commands"

type ActionRow = { id: string; action: Action }

// Scripting 3.2.2 native drag-reorder API (iOS 27+). Derived from the view
// props so it stays in sync with the generated dts.
type ReorderMove = NonNullable<CommonViewProps["reorderContainer"]>["move"]

type ReorderDifference = Parameters<ReorderMove>[0]

/** Preferred card width; the adaptive grid gets as many columns as the container allows. */
const tileMinWidth = 160

const adaptiveColumns = [
  {
    size: { type: "adaptive" as const, min: tileMinWidth, max: "infinity" as const },
    spacing: insetGroupedCardGap
  }
]

type CategoryGroup = { name: string; rows: ActionRow[] }

function matchesCategory(action: Action, category: string): boolean {
  if (category === allCategory) return true
  return action.category === category || action.category.trim() === category.trim()
}

function groupByCategory(actions: Action[]): CategoryGroup[] {
  const byName = new Map<string, ActionRow[]>()
  for (const action of actions) {
    const name = action.category
    const list = byName.get(name) ?? []
    list.push({ id: action.id, action })
    byName.set(name, list)
  }
  const discovered = [...new Set(actions.map(action => action.category))]
  return orderedCategories(discovered).map(name => ({
    name,
    rows: (byName.get(name) ?? []).sort(
      (a, b) => a.action.order - b.action.order || a.action.name.localeCompare(b.action.name)
    )
  }))
}

function ActionCardView(props: {
  row: ActionRow
  onReload: () => Promise<void>
  /** Present only in a picker: a tap on the card picks the Action instead of editing it. */
  onPick?: () => void
}) {
  const { row, onReload, onPick } = props
  return (
    <ActionCard
      itemKey={row.id}
      onPick={onPick}
      {...actionMenuHandlers({
        action: row.action,
        onReload,
        onRun: onPick ? () => onPick() : undefined
      })}
    />
  )
}

/**
 * Reorderable adaptive card grid shared by All Actions and single-category
 * views; the cards and the native drag behaviour are identical, only the data
 * differs — and "All Actions" is itself a category, so there is no second view.
 */
function ReorderableCardGrid(props: {
  rows: ActionRow[]
  reload: () => Promise<void>
  onReorder: (orderedIds: string[]) => void
  onPick?: (action: Action) => void
}) {
  const { rows, reload, onReorder, onPick } = props
  const items = useObservable<ActionRow[]>(() => rows)

  // Keep the observable in sync when the catalog supplies a new sequence.
  useEffect(() => {
    const current = items.value.map(row => row.id).join()
    if (current !== rows.map(row => row.id).join()) items.setValue([...rows])
  }, [rows])

  const move = (difference: ReorderDifference) => {
    const { sources, destination } = difference
    const moving = items.value.filter(row => sources.includes(row.id))
    const remaining = items.value.filter(row => !sources.includes(row.id))
    const index =
      destination.position === "end" ? remaining.length : remaining.findIndex(row => row.id === destination.itemID)
    remaining.splice(index < 0 ? remaining.length : index, 0, ...moving)
    items.setValue(remaining)
    onReorder(remaining.map(row => row.id))
  }

  return (
    <VStack alignment="leading" spacing={0} reorderContainer={{ move }}>
      <LazyVGrid columns={adaptiveColumns} spacing={insetGroupedCardGap} alignment="leading">
        <ForEach
          data={items}
          reorderable
          builder={(row: ActionRow) => (
            <ActionCardView
              key={row.id}
              row={row}
              onReload={reload}
              onPick={onPick ? () => onPick(row.action) : undefined}
            />
          )}
        />
      </LazyVGrid>
    </VStack>
  )
}

/**
 * Second-level Shortcuts view: the cards of one category (or of every category
 * when `category` is `allCategory`, rendered as sections). "All Actions" is a
 * category value, not a separate page, so one component covers both.
 */
export function ActionGrid({
  category,
  actions,
  onReload,
  onPick
}: {
  category: string
  actions: Action[]
  onReload: () => Promise<void>
  /** Present only in a picker: a tap on a card picks that Action. */
  onPick?: (action: Action) => void
}) {
  const [catalog, setCatalog] = useState<Action[]>(actions)
  const [rows, setRows] = useState<ActionRow[]>([])
  const [groups, setGroups] = useState<CategoryGroup[]>([])
  const [loaded, setLoaded] = useState(false)
  const isAll = category === allCategory
  const title = isAll ? t("allActions") : category

  useEffect(() => {
    if (actions.length > 0) setCatalog(actions)
  }, [actions])

  // Navigation destinations can be built before the catalog finishes loading; fall back to a direct read.
  useEffect(() => {
    if (catalog.length > 0) return
    let cancelled = false
    void actionStore
      .list()
      .then(list => {
        if (!cancelled) setCatalog(list)
      })
      .catch(error => {
        void logger.warn("Unable to load action detail from disk", error)
      })
    return () => {
      cancelled = true
    }
  }, [catalog.length === 0])

  useEffect(() => {
    setLastCategory(category)
    const filtered = catalog.filter(action => matchesCategory(action, category))
    if (isAll) {
      const nextGroups = groupByCategory(filtered)
      if (nextGroups.length === 0 && filtered.length > 0) {
        nextGroups.push({ name: t("general"), rows: filtered.map(action => ({ id: action.id, action })) })
      }
      setGroups(nextGroups)
      setRows(filtered.map(action => ({ id: action.id, action })))
    } else {
      const sorted = [...filtered].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
      setGroups([])
      setRows(sorted.map(action => ({ id: action.id, action })))
    }
    setLoaded(true)
  }, [catalog, category])

  const reload = async () => {
    await onReload()
  }

  /** Persist the new id order produced by the native reorder drag. */
  const reorder = (orderedIds: string[]) => {
    void actionStore
      .reorderIds(orderedIds)
      .catch(error => logger.error("CAIO reorder failed", error))
  }

  const createInCategory = async () => {
    const name = await Dialog.prompt({ title: t("newAction"), placeholder: t("name") })
    if (!name?.trim()) return
    let folder = category
    if (isAll) {
      const picked = await Dialog.prompt({ title: t("category"), defaultValue: "General" })
      if (picked === null || !picked.trim()) return
      folder = picked.trim()
    }
    const action = await actionStore.create(name.trim(), folder)
    await reload()
    await editSource(action, reload)
  }

  const empty = loaded && (isAll ? groups.every(group => group.rows.length === 0) : rows.length === 0)

  // Action-only controls (import / new action). Folder Edit/reorder lives on CategoryList.
  const tools = (
    <HStack spacing={12}>
      <Button
        title={t("import")}
        systemImage={Icon.import}
        action={() => {
          void importAction(reload)
        }}
      />
      <Button
        title=""
        systemImage={Icon.add}
        action={() => {
          void createInCategory()
        }}
      />
    </HStack>
  )

  // `<ForEach data={Observable}>` only renders items that exist when it mounts,
  // so the grid must not mount before the catalog has supplied its rows.
  const body = isAll ? (
    <VStack alignment="leading" spacing={insetGroupedSectionGap} padding={{ vertical: insetGroupedListPadY }}>
      {groups.map(group => (
        <VStack key={group.name} alignment="leading" spacing={insetGroupedHeaderToContent}>
          <Text font="headline" foregroundStyle="secondaryLabel" padding={{ leading: insetGroupedRowPadX }}>
            {group.name}
          </Text>
          <ReorderableCardGrid rows={group.rows} reload={reload} onReorder={reorder} onPick={onPick} />
        </VStack>
      ))}
    </VStack>
  ) : rows.length > 0 ? (
    <ReorderableCardGrid rows={rows} reload={reload} onReorder={reorder} onPick={onPick} />
  ) : null

  return (
    <ScrollView
      navigationTitle={title}
      toolbarTitleDisplayMode="inline"
      toolbar={{ topBarTrailing: tools }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      navigationContainerBackground="systemGroupedBackground"
      scrollContentBackground="hidden"
      contentMargins={{ edges: "horizontal", insets: insetGroupedMargin, placement: "scrollContent" }}
      overlay={
        empty ? (
          <ContentUnavailableView title={t("emptyActions")} systemImage="bolt" description={t("emptyActionsHint")} />
        ) : undefined
      }
    >
      {body}
    </ScrollView>
  )
}
