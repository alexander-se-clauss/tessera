import { useEventsOfMaps } from '../hooks/useEventsOfMaps'
import type { GameMap, MapEvent } from '../model/types'
import { tileText } from './warpTexts'

export type Checkpoints = {
  options: Array<{ id: number; label: string }>
  /** False while the events of some maps are not known, so a checkpoint without an option is not missing. */
  isComplete: boolean
  hasFailed: boolean
  retry: () => void
}

/** The checkpoints of all maps. An old one with an interaction is no place to reach. */
export function useCheckpoints(maps: GameMap[], mapId: number, mapEvents: MapEvent[]): Checkpoints {
  const { events, hasFailed, retry } = useEventsOfMaps(maps.map(({ id }) => id).sort((a, b) => a - b))
  const options = maps.flatMap((map) => (map.id === mapId ? mapEvents : events.get(map.id) ?? [])
    .filter(({ type, properties }) => type === 'checkpoint' && !properties.interaction)
    .map((event) => ({ id: event.id, label: `${map.name}: ${event.name}, ${tileText(event)}` })))
  return { options, hasFailed, isComplete: maps.every(({ id }) => id === mapId || events.has(id)), retry }
}
