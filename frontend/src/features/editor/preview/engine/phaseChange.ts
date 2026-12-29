import { isSameValue, PLACEMENT_KINDS } from '../../model/phases'
import type { GameMap, MapObject, PlacedEnemy } from '../../model/types'

type Placed = Pick<GameMap, 'objects' | 'enemies' | 'npcs'>

/** An object of the game with the settings that the phase has changed. Those of `properties` have their own names. */
type ChangedObject = { object: MapObject; fields: ReadonlySet<string> }

/** What a new phase of the story does with the objects of a map in the game. */
export type ObjectChanges = { changed: ChangedObject[]; removed: MapObject[] }

/** What it does with the placed enemies. The engine creates and removes the living ones. */
export type EnemyChanges = {
  /** New, or at another place or of another type, so that they begin again there. */
  placed: PlacedEnemy[]
  /** All others with new settings. */
  changed: PlacedEnemy[]
  removed: string[]
}

export const hasSamePlacements = (before: Placed, after: Placed) => PLACEMENT_KINDS.every((kind) => isSameValue(before[kind], after[kind]))

/**
 * Brings the objects of the game from one phase to another. An object that the phase does not change stays as the player
 * left it, and only the changed settings of the others are replaced. One that is collected stays away.
 */
export function changeObjects(current: MapObject[], before: MapObject[], after: MapObject[]): { objects: MapObject[]; changes: ObjectChanges } {
  const currentById = byId(current)
  const beforeById = byId(before)
  const afterById = byId(after)
  const changed: ChangedObject[] = []
  const objects = after.flatMap((next) => {
    const previous = beforeById.get(next.id)
    if (!previous) return structuredClone(next)
    const object = currentById.get(next.id)
    if (!object) return []
    const fields = changeObject(object, previous, next)
    if (fields.size > 0) changed.push({ object, fields })
    return object
  })
  return { objects, changes: { changed, removed: current.filter(({ id }) => !afterById.has(id)) } }
}

/** Changes the object itself, because other parts of the engine can refer to it. */
function changeObject(object: MapObject, before: MapObject, after: MapObject): Set<string> {
  const copy = structuredClone(after)
  if (before.objectTypeId !== after.objectTypeId) {
    // Its state belongs to the old type.
    Object.assign(object, copy)
    return new Set(['objectTypeId'])
  }
  const fields = changedKeys(before.properties, after.properties)
  if (fields.length > 0) {
    const properties: Record<string, unknown> = { ...object.properties }
    const next = copy.properties as Record<string, unknown>
    for (const key of fields) {
      if (key in next) properties[key] = next[key]
      else delete properties[key]
    }
    object.properties = properties as MapObject['properties']
  }
  if (!isMoved(before, after)) return new Set(fields)
  object.x = after.x
  object.y = after.y
  return new Set([...fields, 'position'])
}

export function findEnemyChanges(before: PlacedEnemy[], after: PlacedEnemy[]): EnemyChanges {
  const beforeById = byId(before)
  const afterIds = byId(after)
  const isPlacedAgain = (enemy: PlacedEnemy) => {
    const previous = beforeById.get(enemy.id)
    return !previous || isMoved(previous, enemy) || previous.facing !== enemy.facing || previous.enemyTypeId !== enemy.enemyTypeId
  }
  return {
    placed: after.filter(isPlacedAgain),
    changed: after.filter((enemy) => !isPlacedAgain(enemy) && !isSameValue(beforeById.get(enemy.id), enemy)),
    removed: before.filter(({ id }) => !afterIds.has(id)).map(({ id }) => id),
  }
}

const byId = <T extends { id: string }>(placements: T[]) => new Map(placements.map((placement) => [placement.id, placement]))

const isMoved = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x !== b.x || a.y !== b.y

function changedKeys(before: object, after: object): string[] {
  const [first, second] = [before as Record<string, unknown>, after as Record<string, unknown>]
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].filter((key) => !isSameValue(first[key], second[key]))
}
