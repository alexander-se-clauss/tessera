import { objectIsSolid, resolveObjectTypeSolidity } from './objectSolidity'
import type { LayerType, MapLayer, MapObject, ObjectType, TileCell, Tileset } from './types'

// Indexes by position, so that a cell does not have to search all tiles and objects of the map.

export const cellKey = (x: number, y: number) => `${x},${y}`

export type TileIndex = Partial<Record<LayerType, Map<string, TileCell>>>

/** The tiles of each layer. The first tile of a cell wins, like in `getTileAt`. */
export function indexTiles(layers: MapLayer[]): TileIndex {
  const index: TileIndex = {}
  for (const layer of layers) {
    if (index[layer.type]) continue
    const cells = new Map<string, TileCell>()
    for (const tile of layer.tiles) {
      const key = cellKey(tile.x, tile.y)
      if (!cells.has(key)) cells.set(key, tile)
    }
    index[layer.type] = cells
  }
  return index
}

/** The objects that start in each cell. */
export function indexObjects(objects: MapObject[]): Map<string, MapObject[]> {
  const index = new Map<string, MapObject[]>()
  for (const object of objects) {
    const key = cellKey(object.x, object.y)
    index.set(key, [...(index.get(key) ?? []), object])
  }
  return index
}

/** The cells that are covered by an object. Without its type, an object covers one cell, like in `findObjectAtCell`. */
export function coveredCells(objects: MapObject[], objectTypes: ObjectType[]): Set<string> {
  const types = new Map(objectTypes.toReversed().map((objectType) => [String(objectType.id), objectType]))
  const cells = new Set<string>()
  for (const object of objects) {
    const objectType = types.get(String(object.objectTypeId))
    const spanX = objectType?.config?.visual?.spanX ?? objectType?.spanX ?? 1
    const spanY = objectType?.config?.visual?.spanY ?? objectType?.spanY ?? 1
    for (let y = object.y; y < object.y + spanY; y += 1) {
      for (let x = object.x; x < object.x + spanX; x += 1) cells.add(cellKey(x, y))
    }
  }
  return cells
}

/** The cells that an object blocks in the preview, like in `ObjectCollisionMap`. */
export function solidObjectCells(objects: MapObject[], objectTypes: ObjectType[], tilesets: Tileset[]): Set<string> {
  const types = new Map(resolveObjectTypeSolidity(objectTypes, tilesets).toReversed().map((objectType) => [String(objectType.id), objectType]))
  return coveredCells(objects.filter((object) => {
    const objectType = types.get(String(object.objectTypeId))
    return objectType !== undefined && object.properties.visible !== false && objectIsSolid(object, objectType)
  }), objectTypes)
}
