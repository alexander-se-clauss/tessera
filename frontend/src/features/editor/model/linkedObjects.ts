import type { MapObject } from './types'

export function findLinkedObjectIds(objects: MapObject[], selectedObjectId: string | null) {
  const selected = selectedObjectId ? objects.find(object => object.id === selectedObjectId) : null
  const emitted = selected?.properties.emitter?.triggerId
  const listened = selected?.properties.listener?.triggerId
  const linked = new Set<string>()
  if (emitted) {
    for (const object of objects) {
      if (object.id !== selectedObjectId && object.properties.listener?.triggerId === emitted) linked.add(object.id)
    }
  }
  if (listened) {
    for (const object of objects) {
      if (object.id !== selectedObjectId && object.properties.emitter?.triggerId === listened) linked.add(object.id)
    }
  }
  return linked
}
