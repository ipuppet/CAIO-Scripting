import { parseSettingNumber, type NumericSettingLimits } from "../../domain/clips"

/**
 * Prompts for a numeric preference and returns the parsed, in-range value, or
 * null when the user cancelled or typed something outside the limits.
 *
 * Shared because every numeric row in Settings showed the same prompt with the
 * same number pad and differ only in their bounds and what they do with a value.
 */
export async function askSettingNumber(options: {
  title: string
  value: number
  limits: NumericSettingLimits
}): Promise<number | null> {
  const entered = await Dialog.prompt({
    title: options.title,
    defaultValue: String(options.value),
    keyboardType: "numberPad"
  })
  return parseSettingNumber(entered, options.limits)
}
