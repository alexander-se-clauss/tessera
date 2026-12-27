import type { MapEvent, MapObject, PlacedEnemy, TriggerListener } from './types'

/** The longest trigger ID of an enemy that the server accepts. */
export const MAX_ENEMY_TRIGGER_ID = 120

/** The trigger IDs that a listener waits for, each one once. */
export function listenedTriggerIds(listener: TriggerListener | null | undefined): string[] {
  return [...new Set([listener?.triggerId, ...listener?.furtherTriggerIds ?? []])].filter((id): id is string => Boolean(id))
}

/** A listener for one ID has no list, like before there could be several. */
export function withTriggerIds(listener: TriggerListener, [first = '', ...others]: string[]): TriggerListener {
  const next: TriggerListener = { ...listener, triggerId: first, furtherTriggerIds: others }
  if (others.length === 0) delete next.furtherTriggerIds
  return next
}

/** Trigger IDs that these objects, events and enemies can fire in the preview, each one once. */
export function firedTriggerIds(objects: MapObject[], events: MapEvent[], enemies: PlacedEnemy[]): string[] {
  const ids = [
    ...objects.flatMap(({ properties }) => [
      properties.emitter?.triggerId,
      readText(properties, 'firesTriggerId'),
      readText(properties.interaction, 'triggerId'),
    ]),
    ...events.map(({ properties }) => {
      const type = readText(properties.interaction, 'type')
      if (type !== 'item' && type !== 'trigger') return null
      return readText(properties.interaction, 'triggerId') ?? readText(properties, 'firesTriggerId')
    }),
    ...enemies.map(({ triggerId }) => triggerId),
  ]
  return [...new Set(ids.filter((id): id is string => Boolean(id)))]
}

/** Whether an object sends the ID, apart from the one with `exceptId`. */
export function isSentByObject(triggerId: string, objects: MapObject[], exceptId?: string): boolean {
  return objects.some(({ id, properties }) => id !== exceptId && properties.emitter?.triggerId === triggerId)
}

export function isSentByEnemy(triggerId: string, enemies: PlacedEnemy[]): boolean {
  return enemies.some((enemy) => enemy.triggerId === triggerId)
}

/** A trigger ID for a new emitter that nothing on the map uses yet. */
export function unusedTriggerId(objects: MapObject[], events: MapEvent[], enemies: PlacedEnemy[]): string {
  const used = new Set([
    ...firedTriggerIds(objects, events, enemies),
    // A listener can still wait for a deleted emitter. A new one must not take over its listeners.
    ...objects.flatMap(({ properties }) => [...listenedTriggerIds(properties.listener), readText(properties, 'respondsToTriggerId')]),
    ...events.flatMap(({ properties }) => listenedTriggerIds(properties.listener as TriggerListener | null | undefined)),
  ])
  let number = objects.filter(({ properties }) => properties.emitter).length + 1
  while (used.has(`trigger_${number}`)) number += 1
  return `trigger_${number}`
}

function readText(source: unknown, key: string): string | null {
  const value = (source as Record<string, unknown> | null | undefined)?.[key]
  return typeof value === 'string' && value ? value : null
}
