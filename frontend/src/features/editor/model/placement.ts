import { defaultEventProperties } from './mapEdits'
import { composedTileDefaultSolid } from './tileCollision'
import type { EventRequest, EventType, GameMap, MapEvent, ObjectTypeRequest, SelectedCell, Tileset } from './types'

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

/** A sound event that changes the music once all enemies of the map are defeated. Its cell has no meaning, so it takes a free one. */
export function newAfterBattleRequest({ width, height }: Pick<GameMap, 'width' | 'height'>, events: MapEvent[]): EventRequest {
  const taken = new Set(events.map(({ x, y }) => y * width + x))
  const free = Array.from({ length: width * height }, (_, index) => index).find((index) => !taken.has(index)) ?? 0
  const properties = { ...defaultEventProperties('sound'), activation: 'on_all_defeated', sound: { action: 'music' } }
  return { ...newEventRequest('sound', { x: free % width, y: Math.floor(free / width) }, properties), name: 'After battle' }
}

/** For an NPC. The copy of a message has everything that the player can do and receive there. */
export function newMessageRequest(cell: SelectedCell, copied: MapEvent | null, isInNamedPhase: boolean): EventRequest {
  const request = newEventRequest('message', cell, { ...(copied?.properties ?? defaultEventProperties('message')), ...(isInNamedPhase && { onlySpoken: true }) })
  return copied ? { ...request, name: copied.name } : request
}
