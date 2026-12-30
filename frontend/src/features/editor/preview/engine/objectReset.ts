import { effectiveResetBehavior } from '../../model/resetBehavior'
import type { MapObject, ResetBehavior } from '../../model/types'
import { type ObjectTypes, typeOfObject } from './mapObjects'
import type { LoadedMap } from './types'

export type ResetMoment = Exclude<ResetBehavior, 'never'>

/**
 * Brings the objects of a map that reset at this moment back to how they were when the map was loaded: their position,
 * state, loot and everything else. Collected objects come back. Returns the objects that were reset.
 */
export function resetObjects(map: LoadedMap, initialObjects: MapObject[], objectTypes: ObjectTypes, moment: ResetMoment): MapObject[] {
  const current = new Map((map.objects ?? []).map((object) => [object.id, object]))
  const reset: MapObject[] = []
  // In the initial order, which decides which object is on top.
  map.objects = initialObjects.flatMap((initial) => {
    const object = current.get(initial.id)
    if (effectiveResetBehavior(initial.properties, typeOfObject(initial, objectTypes)?.config.contactReactions) !== moment) return object ?? []

    // Changes the object itself, because other parts of the engine can refer to it.
    const restored = Object.assign(object ?? {}, structuredClone(initial))
    const { config } = typeOfObject(restored, objectTypes) ?? {}
    if (config?.isStateful) restored.properties.currentState = restored.properties.initialStateId ?? config.stateDefs?.[0]?.id ?? null
    reset.push(restored)
    return restored
  })
  return reset
}
