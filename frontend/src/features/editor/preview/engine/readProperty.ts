/** A property that is not part of the types, for example one of an older object. Null if it is empty or no string. */
export function readStringProperty(properties: unknown, key: string): string | null {
  const value = (properties as Record<string, unknown> | null)?.[key]
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** Like `readStringProperty`, for numbers. */
export function readNumberProperty(properties: unknown, key: string): number | null {
  const value = (properties as Record<string, unknown> | null)?.[key]
  return typeof value === 'number' ? value : null
}
