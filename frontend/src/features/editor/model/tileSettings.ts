import type { ObjectStateDef, ObjectStateTransition, TileGroup, Tileset } from './types'

/** Settings of one tile in its group, stored by tile ID in `metadata.tileOverrides`. */
export type StoredTileSettings = {
  solid?: boolean
  isStateful?: boolean
  stateDefs?: ObjectStateDef[]
  stateTransitions?: ObjectStateTransition[]
}

/** All groups that contain a tile, with its settings there. */
export function findTileInGroups(tileset: Tileset, tileIndex: number): Array<{ group: TileGroup; settings: StoredTileSettings | undefined }> {
  const columns = Math.max(1, tileset.columns)
  const slot = `${tileIndex % columns},${Math.floor(tileIndex / columns)}`
  return (tileset.groups ?? []).filter((group) => group.tiles?.includes(slot)).map((group) => {
    const ref = group.tileRefs?.[(group.tileRefSlots ?? group.tiles!).indexOf(slot)]
    const settings = (group.metadata?.tileOverrides ?? {}) as Record<string, StoredTileSettings>
    // A tile without a position has the ID of its slot.
    return { group, settings: settings[ref?.tileId ?? tileIndex + 1] }
  })
}

/** The states of a tile, or null if it is not an object with states. */
export function tileStates(tileset: Tileset | undefined, tileIndex: number) {
  if (!tileset) return null
  const settings = findTileInGroups(tileset, tileIndex).find((found) => found.settings?.isStateful && found.settings.stateDefs?.length)?.settings
  if (!settings) return null
  return { isStateful: true, stateDefs: settings.stateDefs, stateTransitions: settings.stateTransitions ?? [] }
}
