import { defaultEventProperties } from './mapEdits'
import { composedTileDefaultSolid } from './tileCollision'
import type { EventRequest, EventType, ObjectTypeRequest, SelectedCell, Tileset } from './types'

/** The object type for a tile that has none yet. Takes the name and the collision from the tile. */
export function objectTypeRequestForTile(tileset: Tileset | undefined, tilesetId: number, tileIndex: number): ObjectTypeRequest {
  const metadata = tileset?.tiles.find((tile) => tile.index === tileIndex)?.metadata
  const name = metadata?.groupName
  const defaultSolid = Boolean(
    metadata?.solid ??
    metadata?.defaultSolid ??
    (metadata?.defaultCollision != null
      ? String(metadata.defaultCollision) === 'solid'
      : composedTileDefaultSolid(tileset, tileIndex)),
  )
  return {
    name: typeof name === 'string' && name.trim() ? name : `Object ${tileIndex}`,
    category: 'decoration',
    tilesetId,
    spanX: 1,
    spanY: 1,
    config: { visual: { tileIndex, spanX: 1, spanY: 1 }, defaultSolid },
  }
}

export function newEventRequest(type: EventType, { x, y }: SelectedCell): EventRequest {
  return { name: type === 'game_end' ? 'Game End' : type, x, y, type, iconTile: null, properties: defaultEventProperties(type) }
}
