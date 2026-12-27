import { eventActivation } from './eventActivation'
import type { PlacementList } from './placements'
import type { GameMap, MapEvent, PlacedNpc } from './types'

export const npcList: PlacementList<PlacedNpc> = {
  of: (map) => map.npcs,
  replaceIn: (map, npcs) => ({ ...map, npcs }),
}

/**
 * The upper left corner of a frame in pixels of the map, relative to the cell of the NPC. The feet stand on the lower
 * edge of the cell, in the middle. A taller sprite reaches into the cells above. The editor and the game use the same place.
 */
export function npcFrameOffset(frame: { width: number; height: number }, { tileWidth, tileHeight }: Pick<GameMap, 'tileWidth' | 'tileHeight'>) {
  return { x: Math.round((tileWidth - frame.width) / 2), y: tileHeight - frame.height }
}

/** An NPC says only messages that run with the action key. */
export const canBeSpoken = ({ type, properties }: MapEvent) => type === 'message' && eventActivation(properties) === 'on_interact'

/** What the NPC says when the player talks to it, wherever the event was placed. Null without a usable link. */
export function npcMessage({ messageId }: PlacedNpc, events: MapEvent[]): MapEvent | null {
  return events.find((event) => event.id === messageId && canBeSpoken(event)) ?? null
}

/** The events that run at their own cell. The others are said by an NPC. */
export function eventsWithoutSpeaker(events: MapEvent[], npcs: PlacedNpc[]): MapEvent[] {
  const spoken = new Set(npcs.map(({ messageId }) => messageId))
  return events.filter((event) => !spoken.has(event.id) || !canBeSpoken(event))
}
