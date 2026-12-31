import { effectiveResetBehavior } from '../../model/resetBehavior'
import type { MapObject, ResetBehavior } from '../../model/types'
import { inventoryScopeId } from './inventory'
import { type ObjectTypes, typeOfObject } from './mapObjects'
import { changeObjects, type ObjectChanges } from './phaseChange'
import type { LoadedMap } from './types'

export type ResetMoment = Exclude<ResetBehavior, 'never'>

type MapReset = { maps: LoadedMap[]; moment: ResetMoment }

/**
 * How the placed objects of the loaded maps begin, how they are removed, and how they come back. It changes only the
 * objects. The engine decides when, and ends what a reset object was doing.
 */
export class ObjectLifecycle {
  private readonly objectTypes: ObjectTypes
  /** The objects as they are placed in the current phase of the story, from which a reset starts. They are never changed. */
  private readonly initialByMap = new Map<number, MapObject[]>()
  private readonly removedIdsByMap = new Map<number, Set<string>>()

  constructor(objectTypes: ObjectTypes = new Map()) {
    this.objectTypes = objectTypes
  }

  /** Returns the objects for the game on a map that has just been loaded. */
  begin(mapId: number, placed: MapObject[] | undefined): MapObject[] {
    const removedIds = this.removedIdsByMap.get(mapId)
    const objects = preparedObjects(placed).filter(({ id }) => !removedIds?.has(id))
    this.initialByMap.set(mapId, structuredClone(objects))
    return objects
  }

  /** Brings the objects of the map from one phase of the story to another. A reset then starts from the new one. */
  changePhase(map: LoadedMap, before: MapObject[] | undefined, after: MapObject[] | undefined): ObjectChanges {
    const initial = preparedObjects(after)
    const { objects, changes } = changeObjects(map.objects ?? [], preparedObjects(before), initial)
    this.initialByMap.set(map.id, initial)
    map.objects = objects
    return changes
  }

  /** The object is gone until it is reset. */
  remove(map: LoadedMap, objectId: string): void {
    const removedIds = this.removedIdsByMap.get(map.id) ?? new Set()
    this.removedIdsByMap.set(map.id, removedIds.add(objectId))
    map.objects = (map.objects ?? []).filter((object) => object.id !== objectId)
  }

  /** What resets when the player goes from one map to another, in this order. */
  resetsOnExit(from: LoadedMap, to: LoadedMap, loadedMaps: LoadedMap[]): MapReset[] {
    const leftScope = inventoryScopeId(from)
    const room: MapReset = { maps: [from], moment: 'on_room_exit' }
    if (inventoryScopeId(to) === leftScope) return [room]
    return [room, { maps: loadedMaps.filter((map) => inventoryScopeId(map) === leftScope), moment: 'on_group_exit' }]
  }

  /**
   * Brings the objects of a map that reset at this moment back to how they were when the map was loaded: their position,
   * state, loot and everything else. Removed objects come back. Returns the objects that were reset.
   */
  reset(map: LoadedMap, moment: ResetMoment): MapObject[] {
    const current = new Map((map.objects ?? []).map((object) => [object.id, object]))
    const reset: MapObject[] = []
    // In the initial order, which decides which object is on top.
    map.objects = (this.initialByMap.get(map.id) ?? []).flatMap((initial) => {
      const object = current.get(initial.id)
      if (effectiveResetBehavior(initial.properties, typeOfObject(initial, this.objectTypes)?.config.contactReactions) !== moment) return object ?? []

      // Changes the object itself, because other parts of the engine can refer to it.
      const restored = Object.assign(object ?? {}, structuredClone(initial))
      const { config } = typeOfObject(restored, this.objectTypes) ?? {}
      if (config?.isStateful) restored.properties.currentState = restored.properties.initialStateId ?? config.stateDefs?.[0]?.id ?? null
      this.removedIdsByMap.get(map.id)?.delete(restored.id)
      reset.push(restored)
      return restored
    })
    return reset
  }
}

/**
 * The state of an object changes in the game, starting with the initial one, which a reset needs again.
 * Objects that spawn are not there at first, also after a reset.
 */
function preparedObjects(placed: MapObject[] | undefined): MapObject[] {
  const objects = structuredClone(placed ?? [])
  for (const { properties } of objects) {
    if (properties) properties.currentState = properties.initialStateId ?? null
    if (properties?.listener?.spawns) properties.visible = false
  }
  return objects
}
