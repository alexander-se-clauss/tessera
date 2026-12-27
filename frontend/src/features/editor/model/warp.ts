import { type EventActivation, eventActivation } from './eventActivation'
import type { MapEvent, SelectedCell } from './types'

export type WarpDestination = { mapId: number; x: number; y: number }

export function warpDestination(value: unknown): WarpDestination | null {
  if (!value || typeof value !== 'object') return null
  const { mapId, x, y } = value as WarpDestination
  if (!Number.isSafeInteger(mapId) || mapId <= 0 || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0) return null
  return { mapId, x, y }
}

/** How the player starts the return trip. A trigger ID belongs to the map of the source, so nothing could send it at the destination. */
export function returnActivation(properties: MapEvent['properties']): EventActivation {
  return eventActivation(properties) === 'on_interact' ? 'on_interact' : 'on_enter'
}

/**
 * The way back of a bidirectional warp, as an event at its destination. It is never stored, so it always follows the source.
 * Its ID is the negative one of the source.
 */
export function returnWarp({ id, mapId, x, y, type, properties, ...rest }: MapEvent): MapEvent | null {
  const destination = type === 'warp' && properties.bidirectional === true ? warpDestination(properties.destination) : null
  if (!destination) return null
  const { oneTime, resetBehavior } = properties
  return {
    ...rest, ...destination, id: -id, type,
    properties: { activation: returnActivation(properties), destination: { mapId, x, y }, oneTime, resetBehavior },
  }
}

/** The return routes that start on a map, out of the events of all maps. The oldest one is the last, which is the topmost. */
export function returnWarpsOn(mapId: number, events: MapEvent[]): MapEvent[] {
  return events.flatMap((event) => returnWarp(event) ?? []).filter((back) => back.mapId === mapId).sort((a, b) => a.id - b.id)
}

/** What an activation runs in a cell: the topmost placed event, and then the return route, unless the placed event is a warp itself. */
export function eventsInCell(events: MapEvent[], { x, y }: SelectedCell, activation: EventActivation): { placed?: MapEvent; back?: MapEvent } {
  const inCell = events.filter((event) => event.x === x && event.y === y && eventActivation(event.properties) === activation)
  const placed = inCell.findLast(({ id }) => id >= 0)
  const isWarp = placed?.type === 'warp' && warpDestination(placed.properties.destination) !== null
  return { placed, back: isWarp ? undefined : inCell.findLast(({ id }) => id < 0) }
}
