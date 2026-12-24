import { objectIsPresent } from '../../model/objectSolidity'
import type { MapObject, ObjectType } from '../../model/types'
import type { LoadedMap } from './types'

/** All object types of the project by ID. */
export type ObjectTypes = ReadonlyMap<string, ObjectType>

export type TileSize = Pick<LoadedMap, 'tileWidth' | 'tileHeight'>

export type Box = { x: number; y: number; width: number; height: number }

export function typeOfObject(object: MapObject, objectTypes: ObjectTypes): ObjectType | undefined {
  return objectTypes.get(String(object.objectTypeId))
}

/** Whether the object is there for the player. */
export function isPresent(object: MapObject, objectTypes: ObjectTypes): boolean {
  return objectIsPresent(object, typeOfObject(object, objectTypes))
}

/** Size of the object in cells. Its position is the upper left cell. */
export function objectSpan(objectType: ObjectType): { x: number; y: number } {
  return {
    x: objectType.config.visual.spanX ?? objectType.spanX ?? 1,
    y: objectType.config.visual.spanY ?? objectType.spanY ?? 1,
  }
}

/** An object of an unknown type occupies no cell. */
export function occupiesCell(object: MapObject, objectTypes: ObjectTypes, x: number, y: number): boolean {
  const objectType = typeOfObject(object, objectTypes)
  if (!objectType) return false
  const span = objectSpan(objectType)
  return x >= object.x && x < object.x + span.x && y >= object.y && y < object.y + span.y
}
