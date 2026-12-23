import type { MapEvent, MapObject } from './types'

/** Trigger IDs that these objects and events can fire in the preview, each one once. */
export function firedTriggerIds(objects: MapObject[], events: MapEvent[]): string[] {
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
  ]
  return [...new Set(ids.filter((id): id is string => Boolean(id)))]
}

/** A trigger ID for a new emitter that nothing on the map uses yet. */
export function unusedTriggerId(objects: MapObject[], events: MapEvent[]): string {
  const used = new Set([
    ...firedTriggerIds(objects, events),
    // A listener can still wait for a deleted emitter. A new one must not take over its objects.
    ...objects.flatMap(({ properties }) => [properties.listener?.triggerId, readText(properties, 'respondsToTriggerId')]),
  ])
  let number = objects.filter(({ properties }) => properties.emitter).length + 1
  while (used.has(`trigger_${number}`)) number += 1
  return `trigger_${number}`
}

function readText(source: unknown, key: string): string | null {
  const value = (source as Record<string, unknown> | null | undefined)?.[key]
  return typeof value === 'string' && value ? value : null
}
