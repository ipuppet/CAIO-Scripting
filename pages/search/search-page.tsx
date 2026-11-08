import {
  ContentUnavailableView,
  HStack,
  Label,
  List,
  NavigationLink,
  NavigationStack,
  Section,
  Spacer,
  Text,
  useEffect,
  useObservable,
  useState
} from "scripting"
import { searchAll, type SearchResults } from "../../domain/search/query"
import type { Action } from "../../domain/actions"
import type { ClipItem } from "../../domain/types"
import { t } from "../../lib/i18n"
import { onActionsChanged, onClipsChanged } from "../../lib/events"
import { clipRowBody } from "../clips/clip-row"
import { ClipEditPage } from "../clips/clip-edit-page"
import { actionQuickControls, actionMenuHandlers } from "../actions/action-menu"
import {
  deleteAction,
  editFile,
  editInfo,
  editSource,
  exportAction,
  presentActionInfo,
  runAction,
  togglePinned
} from "../actions/action-commands"

type SearchPick =
  | { kind: "clip"; clip: ClipItem; collection: "clips" | "favorite" }
  | { kind: "action"; action: Action }
  | null

/** Shared search session for phone stack and wide content/detail columns. */
export function useSearchSession() {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResults>({ clips: [], favorites: [], actions: [] })
  const pick = useObservable<SearchPick>(() => null)

  const reload = async () => setResults(await searchAll(query))
  useEffect(() => {
    pick.setValue(null)
    void reload()
  }, [query])
  useEffect(
    () =>
      onClipsChanged(() => {
        void reload()
      }),
    [query]
  )
  useEffect(
    () =>
      onActionsChanged(() => {
        void reload()
      }),
    [query]
  )

  const trimmed = query.trim()
  const empty = results.clips.length === 0 && results.favorites.length === 0 && results.actions.length === 0
  const overlay = !trimmed ? (
    <ContentUnavailableView title={t("search")} systemImage="magnifyingglass" description={t("searchHint")} />
  ) : empty ? (
    <ContentUnavailableView
      title={t("noSearchResults")}
      systemImage="magnifyingglass"
      description={t("noSearchResultsHint")}
    />
  ) : undefined

  const content = (wide: boolean) => (
    <List
      navigationTitle={t("search")}
      {...(wide ? { toolbarTitleDisplayMode: "inline" as const } : {})}
      searchable={{ value: query, onChanged: setQuery, prompt: t("search") }}
      overlay={overlay}
    >
      {results.clips.length > 0 ? (
        <Section header={<Text>{t("clips")}</Text>}>
          {results.clips.map(clip =>
            wide ? (
              <HStack
                key={clip.id}
                contentShape="rect"
                onTapGesture={() => pick.setValue({ kind: "clip", clip, collection: "clips" })}
              >
                {clipRowBody(clip)}
              </HStack>
            ) : (
              <NavigationLink
                key={clip.id}
                destination={<ClipEditPage clip={clip} collection="clips" onSaved={reload} />}
              >
                {clipRowBody(clip)}
              </NavigationLink>
            )
          )}
        </Section>
      ) : null}

      {results.favorites.length > 0 ? (
        <Section header={<Text>{t("favorite")}</Text>}>
          {results.favorites.map(clip =>
            wide ? (
              <HStack
                key={clip.id}
                contentShape="rect"
                onTapGesture={() => pick.setValue({ kind: "clip", clip, collection: "favorite" })}
              >
                {clipRowBody(clip)}
              </HStack>
            ) : (
              <NavigationLink
                key={clip.id}
                destination={<ClipEditPage clip={clip} collection="favorite" onSaved={reload} />}
              >
                {clipRowBody(clip)}
              </NavigationLink>
            )
          )}
        </Section>
      ) : null}

      {results.actions.length > 0 ? (
        <Section header={<Text>{t("actions")}</Text>}>
          {results.actions.map(action => (
            <ActionSearchRow
              key={action.id}
              action={action}
              onReload={reload}
              onOpen={wide ? () => pick.setValue({ kind: "action", action }) : undefined}
            />
          ))}
        </Section>
      ) : null}
    </List>
  )

  const detail = () => {
    const current = pick.value
    if (current?.kind === "clip") {
      return (
        <ClipEditPage
          key={current.clip.id}
          clip={current.clip}
          collection={current.collection}
          onSaved={reload}
          onDone={() => pick.setValue(null)}
        />
      )
    }
    if (current?.kind === "action") {
      return (
        <ContentUnavailableView
          title={current.action.name}
          systemImage={current.action.icon}
          description={t("selectClip")}
        />
      )
    }
    return (
      <ContentUnavailableView
        title={t("selectResult")}
        systemImage="magnifyingglass"
        description={t("selectResultHint")}
      />
    )
  }

  return { content, detail }
}

/** Phone: NavigationStack searchable list. */
export function SearchPage() {
  const session = useSearchSession()
  return <NavigationStack>{session.content(false)}</NavigationStack>
}

function ActionSearchRow({
  action,
  onReload: reload,
  onOpen
}: {
  action: Action
  onReload: () => Promise<void>
  onOpen?: () => void
}) {
  const handlers = actionMenuHandlers({ action, onReload: reload })

  return (
    <HStack spacing={12} onTapGesture={onOpen ?? handlers.onEditSource}>
      <Label title={action.name} systemImage={action.icon} />
      <Spacer />
      {actionQuickControls(handlers)}
    </HStack>
  )
}
