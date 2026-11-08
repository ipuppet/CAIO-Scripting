import { Label, List, Rectangle, Section } from "scripting"
import { t } from "../lib/i18n"

/** Global sidebar destinations only — action categories live in the Actions content column. */
type SidebarTag = "clips" | "favorite" | "actions" | "search" | "settings"

export function parseSidebarTag(tag: string | null): SidebarTag {
  if (tag === "favorite" || tag === "actions" || tag === "search" || tag === "settings") return tag
  // Opaque List.selection index paths → clips.
  return "clips"
}

export function destinationFromRoute(route: string): SidebarTag {
  if (route === "actions" || route === "settings" || route === "search") return route
  return "clips"
}

export function tabIndexForSidebarTag(tag: string | null): number {
  const dest = parseSidebarTag(tag)
  if (dest === "actions") return 1
  if (dest === "settings") return 2
  if (dest === "search") return 3
  return 0
}

const destinations: {
  tag: SidebarTag
  titleKey: "clips" | "favorite" | "actions" | "search" | "settings"
  systemImage: string
}[] = [
  { tag: "clips", titleKey: "clips", systemImage: "doc.on.clipboard" },
  { tag: "favorite", titleKey: "favorite", systemImage: "star" },
  { tag: "actions", titleKey: "actions", systemImage: "bolt" },
  { tag: "search", titleKey: "search", systemImage: "magnifyingglass" },
  { tag: "settings", titleKey: "settings", systemImage: "gear" }
]

/**
 * Global destinations sidebar. Native List + listStyle sidebar.
 * Explicit onTap — List.selection writes index paths / can i.length-crash.
 */
export function AppSidebar({ selection }: { selection: Observable<string | null> }) {
  const current = parseSidebarTag(selection.value)

  const choose = (tag: SidebarTag) => {
    if (selection.value === tag) return
    selection.setValue(tag)
  }

  return (
    <List listStyle="sidebar" navigationTitle="CAIO" toolbarTitleDisplayMode="inline">
      <Section>
        {destinations.map(dest => {
          const selected = current === dest.tag
          return (
            <Label
              key={dest.tag}
              title={t(dest.titleKey)}
              systemImage={dest.systemImage}
              contentShape="rect"
              onTapGesture={() => choose(dest.tag)}
              foregroundStyle={selected ? "accentColor" : "label"}
              {...(selected ? { listRowBackground: <Rectangle fill="secondarySystemFill" /> } : {})}
            />
          )
        })}
      </Section>
    </List>
  )
}
