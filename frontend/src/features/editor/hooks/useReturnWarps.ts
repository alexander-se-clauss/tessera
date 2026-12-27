import { useMemo } from 'react'
import type { GameMap, MapEvent } from '../model/types'
import { returnWarpsOn } from '../model/warp'
import { useEventsOfMaps } from './useEventsOfMaps'

type UseReturnWarpsParams = {
  /** Null while no return route is shown, so that no events are loaded for it. */
  mapId: number | null
  maps: GameMap[]
  /** Of the map, with unsaved changes. */
  events: MapEvent[]
  /** Adds the unsaved changes to the events of another map. */
  withUnsavedChanges: (events: MapEvent[]) => MapEvent[]
}

const NO_IDS: number[] = []
const NO_EVENTS: MapEvent[] = []

/** The return routes on the map, from the bidirectional warps of all maps. They are derived and never saved. */
export function useReturnWarps({ mapId, maps, events, withUnsavedChanges }: UseReturnWarpsParams): MapEvent[] {
  const { events: eventsByMap } = useEventsOfMaps(mapId === null ? NO_IDS : maps.map(({ id }) => id).sort((a, b) => a - b))
  return useMemo(
    () => (mapId === null ? NO_EVENTS : returnWarpsOn(mapId, maps.flatMap(({ id }) => (id === mapId ? events : withUnsavedChanges(eventsByMap.get(id) ?? NO_EVENTS))))),
    [events, eventsByMap, mapId, maps, withUnsavedChanges],
  )
}
