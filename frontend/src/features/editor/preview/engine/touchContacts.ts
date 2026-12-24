import type { MapObject } from '../../model/types'

/** The player stands on an object, or walked against a solid one and is still beside it. */
export type Contact = 'on' | 'against'

type Box = { x: number; y: number; width: number; height: number }

type ContactInput = {
  previous: ReadonlyMap<string, Contact>
  /** Objects that can be touched. */
  objects: MapObject[]
  /** The object that stopped the player in this step. */
  blockedBy: MapObject | null
  isPlayerOn: (object: MapObject) => boolean
  isPlayerBeside: (object: MapObject) => boolean
}

/**
 * The objects that the player touches now. An object that was not in contact before counts as touched once.
 * Walking along a solid object is no contact, but one that began by walking against it lasts until the player leaves.
 */
export function currentContacts({ previous, objects, blockedBy, isPlayerOn, isPlayerBeside }: ContactInput): Map<string, Contact> {
  const contacts = new Map<string, Contact>()
  for (const object of objects) {
    if (isPlayerOn(object)) contacts.set(object.id, 'on')
    else if (object === blockedBy || (previous.get(object.id) === 'against' && isPlayerBeside(object))) contacts.set(object.id, 'against')
  }
  return contacts
}

/** Whether two boxes overlap or have a gap of less than 1 px. The player stops up to 1 px before an obstacle. */
export function areBoxesTouching(a: Box, b: Box): boolean {
  return a.x < b.x + b.width + 1 && b.x < a.x + a.width + 1 && a.y < b.y + b.height + 1 && b.y < a.y + a.height + 1
}
