import type { ContactReactions } from './contactReactions'
import type { DropChances } from './drops'
import type { SavedCollision } from './tileCollision'
import { refOfSlot, savedTileSettings, slotOfTile } from './tileSlots'
import type { ObjectStateDef, ObjectStateTransition, TileGroup, Tileset } from './types'

/** Settings of one tile in its group, stored by tile ID in `metadata.tileOverrides`. */
export type StoredTileSettings = SavedCollision & {
  tileType?: string
  isStateful?: boolean
  stateDefs?: ObjectStateDef[]
  stateTransitions?: ObjectStateTransition[]
  contactReactions?: ContactReactions
  drops?: DropChances
}

/** All groups that contain a tile, with its settings there. */
export function findTileInGroups(tileset: Tileset, tileIndex: number): Array<{ group: TileGroup; settings: StoredTileSettings | undefined }> {
  const slot = slotOfTile(tileIndex, tileset.columns)
  return (tileset.groups ?? []).filter((group) => group.tiles?.includes(slot)).map((group) => {
    // A tile without a position has the ID of its slot.
    const tileId = refOfSlot(group, slot)?.tileId ?? tileIndex + 1
    return { group, settings: savedTileSettings<StoredTileSettings>(group, tileId) }
  })
}

/** The states of a tile, or null if it is not an object with states. */
export function tileStates(tileset: Tileset | undefined, tileIndex: number) {
  if (!tileset) return null
  const settings = findTileInGroups(tileset, tileIndex).find((found) => found.settings?.isStateful && found.settings.stateDefs?.length)?.settings
  if (!settings) return null
  return { isStateful: true, stateDefs: settings.stateDefs, stateTransitions: settings.stateTransitions ?? [] }
}

/** How objects of a tile react to item actions, or undefined if they never do and cannot be destroyed. */
export function tileReactions(tileset: Tileset | undefined, tileIndex: number): ContactReactions | undefined {
  if (!tileset) return undefined
  const reactions = findTileInGroups(tileset, tileIndex).flatMap(({ settings }) => settings?.contactReactions ?? [])
  return reactions.find(({ responses }) => responses.length > 0) ?? reactions.find(({ destructible }) => destructible)
}

/** What objects of a tile can leave when they are destroyed, unless a placed object has its own chances. */
export function tileDrops(tileset: Tileset | undefined, tileIndex: number): DropChances | undefined {
  if (!tileset) return undefined
  return findTileInGroups(tileset, tileIndex).find((found) => found.settings?.drops)?.settings?.drops
}
