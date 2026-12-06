import {
  AccessoryWidgetBackground,
  Button,
  Divider,
  HStack,
  Image,
  Script,
  Spacer,
  Text,
  VStack,
  Widget,
  ZStack
} from "scripting"
import { clipStore } from "./domain/clips"
import { actionStore } from "./domain/actions"
import { CopyClipIntent, RunActionIntent } from "./app_intents"
import { t } from "./lib/i18n"
import { logger } from "./lib/logger"

async function main() {
  // A widget can render clips or actions, so both stores must be warm before
  // either list is read.
  await Promise.all([clipStore.initialize(), actionStore.initialize()])
  const parameter = (Widget.parameter || "clips").toLowerCase()
  const isActions = parameter === "actions"
  const collection = parameter === "favorite" ? "favorite" : "clips"
  const capacity =
    Widget.family === "systemExtraLarge" || Widget.family === "systemExtraLargePortrait"
      ? 12
      : Widget.family === "systemLarge"
        ? 8
        : Widget.family === "systemMedium"
          ? 4
          : 1
  const clips = isActions ? [] : await clipStore.list(collection, "", capacity)
  const actions = isActions ? (await actionStore.list()).slice(0, capacity) : []
  const title = isActions ? t("actions") : collection === "favorite" ? t("favorite") : t("recent")
  const icon = isActions ? "bolt.fill" : collection === "favorite" ? "star.fill" : "doc.on.clipboard.fill"
  const firstText = isActions ? actions[0]?.name : clips[0]?.kind === "image" ? t("image") : clips[0]?.text
  const count = isActions ? actions.length : clips.length
  const reloadPolicy = { policy: "after" as const, date: new Date(Date.now() + 10 * 60 * 1000) }

  if (Widget.family === "accessoryInline") {
    Widget.present(
      <HStack>
        <Image systemName={icon} />
        <Text lineLimit={1}>{firstText || title}</Text>
      </HStack>,
      reloadPolicy
    )
    return
  }

  if (Widget.family === "accessoryCircular") {
    Widget.present(
      <ZStack>
        <AccessoryWidgetBackground />
        <VStack spacing={1}>
          <Image systemName={icon} />
          <Text font="caption">{count}</Text>
        </VStack>
      </ZStack>,
      reloadPolicy
    )
    return
  }

  if (Widget.family === "accessoryRectangular") {
    const content =
      isActions && actions[0] ? (
        <Button intent={RunActionIntent({ id: actions[0].id })}>
          <VStack alignment="leading">
            <HStack>
              <Image systemName={icon} />
              <Text font="headline">{title}</Text>
            </HStack>
            <Text lineLimit={2}>{firstText}</Text>
          </VStack>
        </Button>
      ) : clips[0] ? (
        <Button intent={CopyClipIntent({ id: clips[0].id })}>
          <VStack alignment="leading">
            <HStack>
              <Image systemName={icon} />
              <Text font="headline">{title}</Text>
            </HStack>
            <Text lineLimit={2}>{firstText}</Text>
          </VStack>
        </Button>
      ) : (
        <VStack alignment="leading">
          <HStack>
            <Image systemName={icon} />
            <Text font="headline">{title}</Text>
          </HStack>
          <Text>
            {isActions
              ? t("widgetEmptyActions")
              : collection === "favorite"
                ? t("widgetEmptyFavorite")
                : t("widgetEmptyClips")}
          </Text>
        </VStack>
      )
    Widget.present(
      <ZStack>
        <AccessoryWidgetBackground />
        {content}
      </ZStack>,
      reloadPolicy
    )
    return
  }

  Widget.present(
    <VStack alignment="leading" spacing={8} padding widgetBackground="systemBackground">
      <HStack>
        <Image systemName={icon} foregroundStyle="tintColor" />
        <Text font="headline">{title}</Text>
        <Spacer />
      </HStack>
      <Divider />
      {isActions ? (
        actions.map(action => (
          <Button intent={RunActionIntent({ id: action.id })}>
            <HStack>
              <Image systemName={action.icon} />
              <Text lineLimit={1}>{action.name}</Text>
              <Spacer />
            </HStack>
          </Button>
        ))
      ) : clips.length ? (
        clips.map(clip => (
          <Button intent={CopyClipIntent({ id: clip.id })}>
            <HStack>
              <Image systemName={clip.kind === "image" ? "photo" : "doc.text"} />
              <Text lineLimit={1}>{clip.kind === "image" ? t("image") : clip.text}</Text>
              <Spacer />
            </HStack>
          </Button>
        ))
      ) : (
        <Text foregroundStyle="secondaryLabel">
          {isActions
            ? t("widgetEmptyActions")
            : collection === "favorite"
              ? t("widgetEmptyFavorite")
              : t("widgetEmptyClips")}
        </Text>
      )}
      <Spacer />
    </VStack>,
    reloadPolicy
  )
}

void main().catch(async error => {
  await logger.error("CAIO widget render failed", error)
  Script.exit()
})
