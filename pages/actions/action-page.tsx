import {
  ContentUnavailableView,
  NavigationDestination,
  NavigationStack,
  useEffect,
  useObservable,
  useState,
  type VirtualNode
} from "scripting"
import { actionStore, type Action } from "../../domain/actions"
import { getCreatedCategories, getLastCategory, orderedCategories, setLastCategory } from "../../domain/actions/prefs"
import { onActionsChanged, onCategoryOrderChanged } from "../../lib/events"
import { t } from "../../lib/i18n"
import { logger } from "../../lib/logger"
import { ActionGrid } from "./action-grid"
import { CategoryList } from "./category-list"
import type { CategoryRow } from "../../domain/types"
import { allCategory } from "../../domain/actions"
import { createCategory, importAction } from "./action-commands"

const defaultCategories = ["General", "Clipboard", "Editor"]

function categoryRows(actions: Action[], order: string[]): CategoryRow[] {
  const counts = new Map<string, number>()
  for (const action of actions) {
    counts.set(action.category, (counts.get(action.category) ?? 0) + 1)
  }
  const names: string[] = []
  const add = (name: string) => {
    if (name && !names.includes(name)) names.push(name)
  }
  order.forEach(add)
  defaultCategories.forEach(add)
  actions.forEach(action => add(action.category))
  return names.map(name => ({
    id: name,
    name,
    count: counts.get(name) ?? 0
  }))
}

async function loadCatalog(): Promise<{ listed: Action[]; names: string[] }> {
  try {
    const listed = await actionStore.list()
    const discovered = [...new Set([...listed.map(action => action.category), ...getCreatedCategories()])]
    if (listed.length === 0) void logger.warn("CAIO actions list is empty")
    return { listed, names: orderedCategories(discovered) }
  } catch (error) {
    await logger.error("CAIO actions reload failed", error)
    return { listed: [], names: [] }
  }
}

/** Last opened folder when it still exists, otherwise the pinned All folder when Actions exist. */
function resolveOpenCategory(names: string[]): string | undefined {
  const last = getLastCategory()
  if (last === allCategory || (last && names.includes(last))) return last
  return names.length > 0 ? allCategory : undefined
}

/**
 * Shared Action catalog for phone and wide layouts.
 * `loaded` flips on the first successful load so each host can restore its own
 * navigation state exactly once.
 */
function useActionsCatalog() {
  const [actions, setActions] = useState<Action[]>([])
  const [order, setOrder] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  const reload = async () => {
    const { listed, names } = await loadCatalog()
    setActions(listed)
    setOrder(names)
    setLoaded(true)
  }

  useEffect(() => {
    void reload()
  }, [])
  useEffect(
    () =>
      onActionsChanged(() => {
        void reload()
      }),
    []
  )
  useEffect(
    () =>
      onCategoryOrderChanged(() => {
        void reload()
      }),
    []
  )

  return { actions, rows: categoryRows(actions, order), order, setOrder, reload, loaded }
}

/**
 * Shared Actions session for the phone NavigationStack and the wide content/detail columns.
 * Content = folder list (reorder). Detail = non-lazy card grid for the selected category.
 */
export function useActionsSession() {
  const selected = useObservable<string | null>(() => null)
  const { actions, rows, order, setOrder, reload, loaded } = useActionsCatalog()

  useEffect(() => {
    if (!loaded) return
    const open = resolveOpenCategory(order)
    if (open) {
      setLastCategory(open)
      selected.setValue(open)
    } else {
      selected.setValue(null)
    }
  }, [loaded])

  const select = (category: string) => {
    selected.setValue(category)
    setLastCategory(category)
  }

  // Import / create-category handlers are identical for the phone push list and
  // the wide sidebar, so both build their directory from this one factory.
  const directory = (options: { selected?: string | null; onSelect?: (category: string) => void }) => (
    <CategoryList
      categories={rows}
      totalCount={actions.length}
      onReorder={setOrder}
      onImport={() => {
        void importAction(async () => {
          await reload()
        })
      }}
      onCreateCategory={() => {
        void createCategory(async () => {
          await reload()
        })
      }}
      {...options}
    />
  )

  const content = (wide: boolean) => directory(wide ? { selected: selected.value, onSelect: select } : {})

  const detail = () => {
    const category = selected.value
    if (!category) {
      return (
        <ContentUnavailableView title={t("selectCategory")} systemImage="bolt" description={t("selectCategoryHint")} />
      )
    }
    return <ActionGrid key={category} category={category} actions={actions} onReload={reload} />
  }

  return { content, detail, selected }
}

/**
 * The whole Actions UI as one self-contained stack: folder list (level 1) →
 * card grid (level 2). The Actions tab hosts it as a page; the clip Action
 * picker embeds the same stack in a sheet, so both surfaces share the folder
 * list, the wide/phone split decision and the category the user left open.
 *
 * Two hooks a host may override, both inert on the Actions tab:
 * - `onPick`: a card tap picks that Action instead of editing it.
 * - `toolbarItems`: extra trailing items on the root folder list, for the
 *   picker's Done button (the stack owns its own navigation bar).
 */
export function ActionStackView(props: { onPick?: (action: Action) => void; toolbarItems?: VirtualNode[] }) {
  const path = useObservable<string[]>([])
  const { actions, rows, order, setOrder, reload, loaded } = useActionsCatalog()

  useEffect(() => {
    if (!loaded) return
    const open = resolveOpenCategory(order)
    if (open) {
      setLastCategory(open)
      path.setValue([open])
    } else {
      path.setValue([])
    }
  }, [loaded])

  const grid = (category: string) => (
    <ActionGrid key={category} category={category} actions={actions} onReload={reload} onPick={props.onPick} />
  )

  return (
    <NavigationStack path={path}>
      <CategoryList
        categories={rows}
        totalCount={actions.length}
        onReorder={setOrder}
        onImport={() => {
          void importAction(async () => {
            await reload()
          })
        }}
        onCreateCategory={() => {
          void createCategory(async () => {
            await reload()
          })
        }}
        navigationDestination={<NavigationDestination>{category => grid(category)}</NavigationDestination>}
        toolbarItems={props.toolbarItems}
      />
    </NavigationStack>
  )
}

/** Phone: the shared Action stack. */
export function ActionsPage() {
  return <ActionStackView />
}
