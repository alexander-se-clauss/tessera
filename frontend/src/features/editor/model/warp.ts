export type WarpDestination = { mapId: number; x: number; y: number }

export function warpDestination(value: unknown): WarpDestination | null {
  if (!value || typeof value !== 'object') return null
  const { mapId, x, y } = value as WarpDestination
  if (!Number.isSafeInteger(mapId) || mapId <= 0 || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) return null
  return { mapId, x, y }
}
