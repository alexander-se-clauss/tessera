import { defaultEventProperties } from './mapEdits'
import { composedTileDefaultSolid } from './tileCollision'
import type { EventRequest, EventType, MapEvent, ObjectTypeRequest, SelectedCell, Tileset } from './types'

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

/** The types whose stored name is not their type. */
const EVENT_NAMES: Partial<Record<EventType, string>> = { game_end: 'Game End', advance_story: 'Advance Story' }

export function newEventRequest(type: EventType, { x, y }: SelectedCell, properties = defaultEventProperties(type)): EventRequest {
  return { name: EVENT_NAMES[type] ?? type, x, y, type, iconTile: null, properties }
}

/** For an NPC. The copy of a message has everything that the player can do and receive there. */
export function newMessageRequest(cell: SelectedCell, copied: MapEvent | null, isInNamedPhase: boolean): EventRequest {
  const request = newEventRequest('message', cell, { ...(copied?.properties ?? defaultEventProperties('message')), ...(isInNamedPhase && { onlySpoken: true }) })
  return copied ? { ...request, name: copied.name } : request
}
