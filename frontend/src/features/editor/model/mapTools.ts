import { eraseEnemiesInArea } from './enemies'
import { eraseObjectsInArea, eraseTiles, SOLID_CELL } from './mapEdits'
import type { EditorTab, GameMap, LayerType, MapEvent, ObjectType, SelectedArea, TileCell } from './types'
import { normalizeSelectedArea } from './utils'

/** The tabs that paint tiles. Each has the name of its layer. */
export type TileTab = Extract<EditorTab, LayerType>

export function isTileTab(tab: EditorTab): tab is TileTab {
  return tab === 'background' || tab === 'collision'
}

/** What the brush paints on the tab, or null without a selected tile. */
export function brushTile(tab: TileTab, tilesetId: number | null, tileIndex: number | null): Pick<TileCell, 'tilesetId' | 'tileIndex'> | null {
  if (tab === 'collision') return SOLID_CELL
  return tileIndex !== null && tilesetId ? { tilesetId, tileIndex } : null
}

/** Erases what the tab edits. Events are not part of the map, see `eventsInArea`. */
export function eraseAreaOnTab(map: GameMap, tab: Exclude<EditorTab, 'events'>, objectTypes: ObjectType[], area: SelectedArea): GameMap {
  if (tab === 'objects') return eraseTiles(eraseObjectsInArea(map, objectTypes, area), 'object', area)
  if (tab === 'enemies') return eraseEnemiesInArea(map, area)
  return eraseTiles(map, tab, area)
}

export function eventsInArea(events: MapEvent[], area: SelectedArea): MapEvent[] {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  return events.filter((event) => event.x >= minX && event.x <= maxX && event.y >= minY && event.y <= maxY)
}
