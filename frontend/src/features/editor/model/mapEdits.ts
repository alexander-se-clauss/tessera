import type { EventType, GameMap, LayerType, MapObject, ObjectInstanceProperties, ObjectType, SelectedArea, SelectedCell, TileCell, Tileset } from './types'
import { findObjectAtCell, getLayerByType, normalizeSelectedArea, removeTileCell, updateLayerTiles, upsertTileCell } from './utils'

/** The area that covers a single cell. */
export function cellArea(x: number, y: number): SelectedArea {
  return { start: { x, y }, end: { x, y } }
}

/** The content of a cell in the `collision` layer. It blocks the whole cell. */
export const SOLID_CELL: Pick<TileCell, 'tilesetId' | 'tileIndex'> = { tilesetId: null, tileIndex: 0 }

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
  return updateLayerTiles(map, layerType, tiles)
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

/** Removes all objects that overlap the area with at least one of their cells. */
export function eraseObjectsInArea(map: GameMap, objectTypes: ObjectType[], area: SelectedArea): GameMap {
  const { minX, minY, maxX, maxY } = normalizeSelectedArea(area)
  const objects = (map.objects ?? []).filter((object) => {
    const objectType = objectTypes.find((candidate) => String(candidate.id) === String(object.objectTypeId))
    const spanX = objectType?.config.visual.spanX ?? objectType?.spanX ?? 1
    const spanY = objectType?.config.visual.spanY ?? objectType?.spanY ?? 1
    const overlaps =
      object.x <= maxX &&
      object.x + spanX - 1 >= minX &&
      object.y <= maxY &&
      object.y + spanY - 1 >= minY
    return !overlaps
  })
  return { ...map, objects }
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

/** Places the object and removes the tile of the `object` layer in the same cell. */
export function convertTileToObject(map: GameMap, nextObject: MapObject): GameMap {
  return placeObject(eraseTiles(map, 'object', cellArea(nextObject.x, nextObject.y)), nextObject)
}

export function makeMapObject(id: string, objectType: ObjectType, x: number, y: number): MapObject {
  return { id, objectTypeId: objectType.id, x, y, properties: makeObjectProperties(objectType) }
}

function makeObjectProperties(objectType: ObjectType): ObjectInstanceProperties {
  const base: ObjectInstanceProperties = {
    objectTypeId: objectType.id,
    currentState: objectType.config.defaultState ?? null,
    movement: null,
    interaction: null,
    solidOverride: null,
  }

  if (objectType.config.objectKind !== 'door') return base

  return {
    ...base,
    currentState: 'closed',
    initialState: 'closed',
    interaction: { type: 'door' },
    states: {
      closed: {
        sprite: { tilesetId: objectType.tilesetId, tileIndex: objectType.config.visual.tileIndex },
        collision: 'solid',
      },
      open: {
        sprite: { tilesetId: objectType.tilesetId, tileIndex: objectType.config.visual.tileIndex },
        collision: 'passable',
      },
    },
    trigger: { type: 'key', requiredItem: 'small_key', consume: true },
    persistence: 'one_shot',
  }
}

export function defaultEventProperties(eventType: EventType): Record<string, unknown> {
  if (eventType === 'door' || eventType === 'item') {
    return { interaction: { type: 'item', itemType: 'small_key', amount: 1, consume: true } }
  }
  if (eventType === 'trigger') {
    return { interaction: { type: 'trigger', triggerId: '' } }
  }
  return {}
}

export function composedTileDefaultSolid(tileset: Tileset | undefined, tileIndex: number): boolean {
  if (!tileset?.tileMap || Object.keys(tileset.tileMap).length === 0) return false
  const slot = `${tileIndex % Math.max(1, tileset.columns)},${Math.floor(tileIndex / Math.max(1, tileset.columns))}`
  for (const group of tileset.groups ?? []) {
    const slotIndex = (group.tiles ?? []).indexOf(slot)
    if (slotIndex < 0) continue
    const tileRef = group.tileRefs?.[slotIndex]
    const overrides = (group.metadata?.tileOverrides ?? {}) as Record<string, { solid?: boolean }>
    const override = tileRef ? overrides[String(tileRef.tileId)] : undefined
    return Boolean(
      override?.solid ??
      group.solid ??
      group.metadata?.solid ??
      (String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall' || tileset.type === 'object'),
    )
  }
  return false
}
