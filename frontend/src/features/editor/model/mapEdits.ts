import type { EventType, GameMap, LayerType, MapObject, ObjectInstanceProperties, ObjectType, SelectedArea, SelectedCell, TileCell } from './types'
import { findObjectAtCell, getLayerByType, normalizeSelectedArea, removeTileCell, updateLayerTiles, upsertTileCell } from './utils'

/** The area that covers a single cell. */
export function cellArea(x: number, y: number): SelectedArea {
  return { start: { x, y }, end: { x, y } }
}

/** Returns the same map if nothing changes, so that it is not saved. */
function editTilesInArea(
  map: GameMap,
  layerType: LayerType,
  area: SelectedArea,
  editCell: (tiles: TileCell[], x: number, y: number) => TileCell[],
): GameMap {
  const layer = getLayerByType(map, layerType)
  if (!layer) return map
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  let tiles = layer.tiles
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      tiles = editCell(tiles, x, y)
    }
  }
  return tiles === layer.tiles ? map : updateLayerTiles(map, layerType, tiles)
}

/** Sets every cell of the area to the tile. Does not clip the area to the map size. */
export function paintTiles(map: GameMap, layerType: LayerType, area: SelectedArea, tile: Pick<TileCell, 'tilesetId' | 'tileIndex'>): GameMap {
  return editTilesInArea(map, layerType, area, (tiles, x, y) => (
    upsertTileCell(tiles, { x, y, tilesetId: tile.tilesetId, tileIndex: tile.tileIndex })
  ))
}

/** Sets every cell on the straight line between two cells to the tile, including both ends. */
export function paintTileLine(map: GameMap, layerType: LayerType, from: SelectedCell, to: SelectedCell, tile: Pick<TileCell, 'tilesetId' | 'tileIndex'>): GameMap {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1)
  let next = map
  for (let step = 0; step <= steps; step += 1) {
    const x = Math.round(from.x + ((to.x - from.x) * step) / steps)
    const y = Math.round(from.y + ((to.y - from.y) * step) / steps)
    next = paintTiles(next, layerType, cellArea(x, y), tile)
  }
  return next
}

export function eraseTiles(map: GameMap, layerType: LayerType, area: SelectedArea): GameMap {
  return editTilesInArea(map, layerType, area, removeTileCell)
}

function spanOf(object: MapObject, objectTypes: ObjectType[]) {
  const objectType = objectTypes.find((candidate) => String(candidate.id) === String(object.objectTypeId))
  return { spanX: objectType?.config.visual.spanX ?? objectType?.spanX ?? 1, spanY: objectType?.config.visual.spanY ?? objectType?.spanY ?? 1 }
}

/** Removes all objects that overlap the area with at least one of their cells. Returns the same map if there are none. */
export function eraseObjectsInArea(map: GameMap, objectTypes: ObjectType[], area: SelectedArea): GameMap {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  const before = map.objects ?? []
  const objects = before.filter((object) => {
    const { spanX, spanY } = spanOf(object, objectTypes)
    const overlaps =
      object.x <= maxX &&
      object.x + spanX - 1 >= minX &&
      object.y <= maxY &&
      object.y + spanY - 1 >= minY
    return !overlaps
  })
  return objects.length === before.length ? map : { ...map, objects }
}

/** Removes the topmost object that covers the cell. Returns the same map if there is none. */
export function eraseObjectAt(map: GameMap, objectTypes: ObjectType[], x: number, y: number): GameMap {
  const object = findObjectAtCell(map.objects ?? [], objectTypes, x, y)
  if (!object) return map
  return { ...map, objects: (map.objects ?? []).filter((candidate) => candidate.id !== object.id) }
}

/** Adds the object and replaces objects that start in the same cell. */
export function placeObject(map: GameMap, nextObject: MapObject): GameMap {
  const { x, y } = nextObject
  return { ...map, objects: [...(map.objects ?? []).filter((object) => !(object.x === x && object.y === y)), nextObject] }
}

/**
 * Moves the upper left cell of the object. Returns the same map if it would leave the map, or if another object starts
 * there, so that none is lost while one is dragged across it.
 */
export function moveObject(map: GameMap, objectTypes: ObjectType[], objectId: string, { x, y }: SelectedCell): GameMap {
  const object = map.objects.find(({ id }) => id === objectId)
  if (!object || map.objects.some((other) => other.x === x && other.y === y)) return map
  const { spanX, spanY } = spanOf(object, objectTypes)
  if (x < 0 || y < 0 || x + spanX > map.width || y + spanY > map.height) return map
  return { ...map, objects: map.objects.map((other) => (other === object ? { ...object, x, y } : other)) }
}

/** Places the object and removes the tile of the `object` layer in the same cell. */
export function convertTileToObject(map: GameMap, nextObject: MapObject): GameMap {
  return placeObject(eraseTiles(map, 'object', cellArea(nextObject.x, nextObject.y)), nextObject)
}

export function makeMapObject(id: string, objectType: ObjectType, x: number, y: number): MapObject {
  return { id, objectTypeId: objectType.id, x, y, properties: makeObjectProperties(objectType) }
}

function makeObjectProperties(objectType: ObjectType): ObjectInstanceProperties {
  return {
    objectTypeId: objectType.id,
    currentState: objectType.config.defaultState ?? null,
    movement: null,
    interaction: null,
    solidOverride: null,
  }
}

export function defaultEventProperties(eventType: EventType): Record<string, unknown> {
  if (eventType === 'checkpoint') return { activation: 'on_enter' }
  if (eventType === 'message') return { text: '' }
  if (eventType === 'sound') return { activation: 'on_enter', sound: { action: 'effect' } }
  if (eventType === 'advance_story') return { activation: 'on_enter' }
  if (eventType === 'game_end') return { activation: 'on_enter', victoryMessage: '' }
  if (eventType === 'trigger') {
    return { interaction: { type: 'trigger', triggerId: '' } }
  }
  return {}
}
