import { findTileInGroups, tileStates } from './tileSettings'
import type { MapObject, ObjectStateDef, ObjectType, Tileset } from './types'

/** The state of an object with states: the current one, else the initial one, else the first one. */
export function currentStateDef(obj: MapObject, objectType: ObjectType | undefined): ObjectStateDef | null {
  const { isStateful, stateDefs } = objectType?.config ?? {}
  if (!isStateful || !stateDefs?.length) return null
  const currentId = obj.properties.currentState ?? obj.properties.initialStateId
  return stateDefs.find((state) => state.id === currentId || state.name === currentId) ?? stateDefs[0]
}

/** Whether an object is there for the player. Hidden and absent objects still receive triggers. */
export function objectIsPresent(obj: MapObject, objectType: ObjectType | undefined): boolean {
  return obj.properties.visible !== false && !currentStateDef(obj, objectType)?.absent
}

/**
 * Whether an object blocks the player, in the preview and in the Collision tab.
 * `objectType` must come from `resolveObjectTypes`, which adds the settings of its tileset.
 */
export function objectIsSolid(obj: MapObject, objectType: ObjectType): boolean {
  const state = currentStateDef(obj, objectType)
  if (state) return !state.absent && state.collision === 'solid'

  // Legacy door model
  if (obj.properties.interaction?.type === 'door') {
    return obj.properties.currentState !== 'open'
  }

  return obj.properties.solidOverride ?? objectType.config.defaultSolid
}

/** Adds the states and transitions that are defined for the tile of each object type. They are stored only in the tileset. */
export function resolveObjectTypeStates(objectTypes: ObjectType[], tilesets: Tileset[]): ObjectType[] {
  return objectTypes.map((objectType) => {
    const states = tileStates(tilesets.find((candidate) => candidate.id === objectType.tilesetId), objectType.config.visual.tileIndex)
    if (!states && !objectType.config.isStateful) return objectType
    return { ...objectType, config: { ...objectType.config, isStateful: false, stateDefs: undefined, stateTransitions: undefined, ...states } }
  })
}

/** Object types with the settings of their tile: its states, and solid by default if the tile is solid. */
export function resolveObjectTypes(objectTypes: ObjectType[], tilesets: Tileset[]): ObjectType[] {
  return resolveObjectTypeStates(objectTypes, tilesets).map((objectType) => {
    if (objectType.config.defaultSolid) return objectType
    const tileset = tilesets.find((candidate) => candidate.id === objectType.tilesetId)
    if (!composedTileIsSolid(tileset, objectType.config.visual.tileIndex)) return objectType
    return {
      ...objectType,
      config: {
        ...objectType.config,
        defaultSolid: true,
      },
    }
  })
}

function composedTileIsSolid(tileset: Tileset | undefined, tileIndex: number): boolean {
  if (!tileset?.tileMap || Object.keys(tileset.tileMap).length === 0) return false
  const [found] = findTileInGroups(tileset, tileIndex)
  if (!found) return false
  const { group, settings } = found
  return Boolean(
    settings?.solid ??
    group.solid ??
    group.metadata?.solid ??
    (String(group.metadata?.defaultCollision ?? 'none') === 'solid' || group.type === 'wall' || tileset.type === 'object'),
  )
}
