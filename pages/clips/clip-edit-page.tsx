import {
  Button,
  EnvironmentValuesReader,
  HStack,
  Image,
  Markdown,
  ScrollView,
  Spacer,
  Text,
  TextField,
  VStack,
  ZStack,
  useEffect,
  useRef,
  useState
} from "scripting"
import { clipStore } from "../../domain/clips"
import { pickAndRunAction } from "./clip-actions"
import type { ClipCollection, ClipItem } from "../../domain/types"
import { Icon } from "../../lib/icons"
import { t } from "../../lib/i18n"
import { showClipLimitNotice } from "./clip-notice"

function looksLikeMarkdown(text: string): boolean {
  return (
    /(?:^|\n)\s{0,3}(#{1,6}\s|```|>\s|\*\s|\-\s|\d+\.\s|\[[^\]]+\]\([^\)]+\))/m.test(text) ||
    (/\*\*[^*]+\*\*|__[^_]+__/.test(text) && text.includes("\n"))
  )
}

export function ClipEditPage({
  clip = null,
  collection = "clips",
  onSaved,
  onLeave,
  onDone
}: {
  clip?: ClipItem | null
  collection?: ClipCollection
  onSaved?: () => void | Promise<void>
  /** Called when the page appears/leaves — used to clear list selection so the multi-select bar does not flash. */
  onLeave?: () => void
  /** Replaces dismiss after Done — split-view detail has nothing to pop. */
  onDone?: () => void
}) {
  const isImage = clip?.kind === "image"
  const initial = clip?.kind === "text" ? clip.text : ""
  const [tag, setTag] = useState(clip?.tag ?? "")
  const [text, setText] = useState(initial)
  /** Markdown opens in preview; user can switch to the simple text field. */
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(() => !isImage && looksLikeMarkdown(initial))
  /**
   * A vertical TextField only takes taps on its text, not on the blank space of
   * its frame. Re-mounting it with `autofocus` on any tap makes the whole page
   * raise the keyboard; blurring drops back to the tap-to-focus layer.
   */
  const [armed, setArmed] = useState(!clip)
  const didSave = useRef(false)

  useEffect(() => {
    // Clear list multi-select as soon as edit is open.
    onLeave?.()
  }, [])

  const writeClip = async (): Promise<boolean> => {
    if (isImage && clip) {
      await clipStore.update(clip.id, { tag: tag.trim() || null })
      return true
    }
    if (clip?.kind === "text") {
      await clipStore.update(clip.id, { text, tag: tag.trim() || null })
      return true
    }
    if (!text.trim()) return false
    await clipStore.addText(text, collection === "trash" ? "clips" : collection)
    await showClipLimitNotice()
    return true
  }

  // Saves at most once per page instance, whichever host dismisses it first.
  const save = async () => {
    if (didSave.current) return
    didSave.current = true
    if (!(await writeClip())) return
    await onSaved?.()
  }

  // `pickAndRunAction` reports a failed Action itself, so this only has to
  // adopt the text a successful one produced.
  const runAction = async () => {
    // `text` is the unsaved buffer, which no store lookup could recover, so it
    // rides along as the run's starting text.
    const result = await pickAndRunAction({ clip: clip ?? null, text })
    if (result !== null) {
      setText(result)
      if (looksLikeMarkdown(result)) setShowMarkdownPreview(true)
    }
  }

  const share = async () => {
    if (isImage && clip) {
      const path = clipStore.absolutePath(clip.imagePath)
      if (path) await ShareSheet.present([path])
    } else if (text) await ShareSheet.present([text])
  }

  const editTag = async () => {
    const value = await Dialog.prompt({ title: t("tag"), defaultValue: tag })
    if (value !== null) setTag(value.trim())
  }

  return (
    <EnvironmentValuesReader keys={["dismiss"]}>
      {env => (
        <VStack
          navigationTitle=""
          toolbarTitleDisplayMode="inline"
          navigationBarTitleDisplayMode="inline"
          frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
          onAppear={() => {
            onLeave?.()
          }}
          onDisappear={() => {
            onLeave?.()
            void save()
          }}
          toolbar={{
            topBarTrailing: (
              <HStack>
                {!isImage && looksLikeMarkdown(text) && (
                  <Button
                    title={showMarkdownPreview ? t("edit") : t("preview")}
                    systemImage={showMarkdownPreview ? Icon.edit : "eye"}
                    action={() => setShowMarkdownPreview(value => !value)}
                  />
                )}
                <Button
                  title={t("tag")}
                  systemImage={Icon.tag}
                  action={() => {
                    void editTag()
                  }}
                />
                {!isImage && (
                  <Button
                    title={t("actions")}
                    systemImage={Icon.actionsCircle}
                    action={() => {
                      void runAction()
                    }}
                  />
                )}
                <Button
                  title={t("share")}
                  systemImage={Icon.share}
                  action={() => {
                    void share()
                  }}
                />
                <Button
                  title={t("done")}
                  action={() => {
                    void save().then(() => {
                      if (onDone) return onDone()
                      onLeave?.()
                      env.dismiss()
                    })
                  }}
                />
              </HStack>
            )
          }}
        >
          {isImage && clip ? (
            <ScrollView padding>
              <VStack spacing={12} alignment="leading">
                <Image
                  filePath={clipStore.absolutePath(clip.imagePath)!}
                  resizable
                  aspectRatio={{ value: null, contentMode: "fit" }}
                  frame={{ maxWidth: "infinity" }}
                  clipShape={{ type: "rect", cornerRadius: 12 }}
                />
                {tag ? (
                  <Text font="caption" foregroundStyle="secondaryLabel">
                    #{tag}
                  </Text>
                ) : null}
                <Spacer />
              </VStack>
            </ScrollView>
          ) : showMarkdownPreview ? (
            <ScrollView padding frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
              <Markdown content={text || " "} theme="github" useDefaultHighlighterTheme />
            </ScrollView>
          ) : armed ? (
            <TextField
              title=""
              prompt={t("clips")}
              value={text}
              onChanged={setText}
              axis="vertical"
              autofocus
              textFieldStyle="plain"
              padding
              onBlur={() => setArmed(false)}
              frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
            />
          ) : (
            <ZStack
              alignment="topLeading"
              contentShape="rect"
              frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
              onTapGesture={() => setArmed(true)}
            >
              <TextField
                title=""
                prompt={t("clips")}
                value={text}
                onChanged={setText}
                axis="vertical"
                textFieldStyle="plain"
                allowsHitTesting={false}
                padding
                frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
              />
            </ZStack>
          )}
        </VStack>
      )}
    </EnvironmentValuesReader>
  )
}
