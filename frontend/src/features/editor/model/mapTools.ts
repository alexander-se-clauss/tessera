import { eraseEnemiesInArea } from './enemies'
import { eraseObjectsInArea, eraseTiles } from './mapEdits'
import type { EditorTab, GameMap, MapEvent, ObjectType, SelectedArea } from './types'
import { erasePlacementsInArea } from './placements'
import { npcList } from './npcs'
import { normalizeSelectedArea } from './utils'

/** Erases what the tab edits. Events are not part of the map, see `eventsInArea`. The Collision tab edits nothing. */
export function eraseAreaOnTab(map: GameMap, tab: Exclude<EditorTab, 'events' | 'collision'>, objectTypes: ObjectType[], area: SelectedArea): GameMap {
  if (tab === 'objects') return eraseTiles(eraseObjectsInArea(map, objectTypes, area), 'object', area)
  if (tab === 'enemies') return eraseEnemiesInArea(map, area)
  if (tab === 'npcs') return erasePlacementsInArea(npcList, map, area)
  return eraseTiles(map, tab, area)
}

export function eventsInArea(events: MapEvent[], area: SelectedArea): MapEvent[] {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  return events.filter((event) => event.x >= minX && event.x <= maxX && event.y >= minY && event.y <= maxY)
}
