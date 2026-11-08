import { HStack, Spacer, Text } from "scripting"
import { ColoredGlyphIcon } from "../../lib/colored-glyph-icon"

/** iOS-style settings row: leading icon + title, optional trailing secondary value. */
export function SettingRow(props: { title: string; systemName: string; color: string; value?: string }) {
  const { title, systemName, color, value } = props
  return (
    <HStack spacing={12}>
      <ColoredGlyphIcon systemName={systemName} color={color} />
      <Text>{title}</Text>
      <Spacer />
      {value ? (
        <Text foregroundStyle="secondaryLabel" lineLimit={1}>
          {value}
        </Text>
      ) : null}
    </HStack>
  )
}
