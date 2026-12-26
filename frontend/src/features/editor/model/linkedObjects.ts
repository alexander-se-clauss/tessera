import { listenedTriggerIds } from './triggerIds'
import type { MapObject } from './types'

export function findLinkedObjectIds(objects: MapObject[], selectedObjectId: string | null) {
  const selected = selectedObjectId ? objects.find(object => object.id === selectedObjectId) : null
  const emitted = selected?.properties.emitter?.triggerId
  const listened = listenedTriggerIds(selected?.properties.listener)
  const linked = new Set<string>()
  if (emitted) {
    for (const object of objects) {
      if (object.id !== selectedObjectId && listenedTriggerIds(object.properties.listener).includes(emitted)) linked.add(object.id)
    }
  }
  for (const { id, properties } of objects) {
    if (id !== selectedObjectId && properties.emitter && listened.includes(properties.emitter.triggerId)) linked.add(id)
  }
  return linked
}
