import type { GameMap, SelectedArea, SelectedCell } from './types'
import { normalizeSelectedArea } from './utils'

/** Something of which a cell of the map has at most one, such as an enemy or an NPC. */
export type Placement = SelectedCell & { id: string }

/** Where the map holds all placements of one kind. */
export type PlacementList<T extends Placement> = {
  of: (map: GameMap) => T[]
  replaceIn: (map: GameMap, placements: T[]) => GameMap
}

// All changes return the same map if nothing changes, so that it is not saved.

const isInMap = ({ width, height }: GameMap, { x, y }: SelectedCell) => x >= 0 && y >= 0 && x < width && y < height

export function findPlacementAt<T extends Placement>(placements: T[], { x, y }: SelectedCell): T | null {
  return placements.find((placement) => placement.x === x && placement.y === y) ?? null
}

/** Adds the placement and replaces the one in the same cell. */
export function addPlacement<T extends Placement>(list: PlacementList<T>, map: GameMap, added: T): GameMap {
  if (!isInMap(map, added)) return map
  return list.replaceIn(map, [...list.of(map).filter(({ x, y }) => x !== added.x || y !== added.y), added])
}

/** Does nothing if another placement is in the cell, so that none is lost while one is dragged across it. */
export function movePlacement<T extends Placement>(list: PlacementList<T>, map: GameMap, id: string, { x, y }: SelectedCell): GameMap {
  if (!isInMap(map, { x, y }) || findPlacementAt(list.of(map), { x, y })) return map
  return mapPlacement(list, map, id, (placement) => ({ ...placement, x, y }))
}

/** Use `movePlacement` for the position. */
export function changePlacement<T extends Placement>(list: PlacementList<T>, map: GameMap, id: string, changes: Partial<Omit<T, 'id'>>): GameMap {
  return mapPlacement(list, map, id, (placement) => ({ ...placement, ...changes }))
}

export function erasePlacementsInArea<T extends Placement>(list: PlacementList<T>, map: GameMap, area: SelectedArea): GameMap {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  const placements = list.of(map)
  const rest = placements.filter(({ x, y }) => x < minX || x > maxX || y < minY || y > maxY)
  return rest.length === placements.length ? map : list.replaceIn(map, rest)
}

function mapPlacement<T extends Placement>(list: PlacementList<T>, map: GameMap, id: string, change: (placement: T) => T): GameMap {
  const placements = list.of(map)
  if (!placements.some((placement) => placement.id === id)) return map
  return list.replaceIn(map, placements.map((placement) => (placement.id === id ? change(placement) : placement)))
}
