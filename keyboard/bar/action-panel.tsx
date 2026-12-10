/**
 * Action panel: the catalog as horizontal capsules, icon leading and name trailing, that wrap
 * across the data area and scroll once they run out of rows.
 *
 * A `FlowLayout` rather than `LazyVGrid`: every capsule should be only as wide as its content,
 * and inside a fixed-height keyboard region a lazy grid's first layout is unpredictable.
 */

import { FlowLayout, HStack, Image, ScrollView, Text, VStack, type VirtualNode } from "scripting"
import type { Action } from "../../domain/types"
import { t } from "../../lib/i18n"

const capsuleBackground = {
  light: "rgba(118,118,128,0.16)" as const,
  dark: "rgba(118,118,128,0.32)" as const
}

export function ActionPanel(props: { actions: Action[]; onRun: (action: Action) => void }): VirtualNode {
  const { actions, onRun } = props

  if (actions.length === 0) {
    return (
      <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <Text foregroundStyle="secondaryLabel">{t("emptyActions")}</Text>
      </VStack>
    )
  }

  const capsule = (action: Action) => (
    <HStack
      key={action.id}
      spacing={8}
      padding={{ horizontal: 14, vertical: 8 }}
      background={capsuleBackground}
      clipShape="capsule"
      contentShape="capsule"
      onTapGesture={() => onRun(action)}
    >
      <Image systemName={action.icon} font="body" />
      <Text font="body" lineLimit={1}>
        {action.name}
      </Text>
      {action.needsApp ? (
        <Image
          systemName="arrow.up.forward.app"
          font="caption2"
          foregroundStyle="tertiaryLabel"
          accessibilityLabel={t("needsApp")}
        />
      ) : null}
    </HStack>
  )

  return (
    <ScrollView padding={{ vertical: 6 }}>
      <FlowLayout spacing={8} frame={{ maxWidth: "infinity" }}>
        {actions.map(action => capsule(action))}
      </FlowLayout>
    </ScrollView>
  )
}
