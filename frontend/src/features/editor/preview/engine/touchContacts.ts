import type { MapObject } from '../../model/types'
import { type Box, isPresent, type ObjectTypes, objectSpan, occupiesCell, type TileSize, typeOfObject } from './mapObjects'
import type { PlayerEntity } from './PlayerEntity'

/** The player stands on an object, or walked against a solid one and is still beside it. */
export type Contact = 'on' | 'against'

/** The objects that the player touches, by ID. */
export type Contacts = ReadonlyMap<string, Contact>

type ContactInput = {
  previous: Contacts
  objects: MapObject[]
  objectTypes: ObjectTypes
  tileSize: TileSize
  player: Pick<PlayerEntity, 'tileX' | 'tileY' | 'collisionBox'>
  /** The object that stopped the player in this step. */
  blockedBy: MapObject | null
}

/**
 * The objects that the player touches now, and those of them that were not in contact before. They count as touched once.
 * Walking along a solid object is no contact, but one that began by walking against it lasts until the player leaves.
 */
export function updateContacts({ previous, objects, objectTypes, tileSize, player, blockedBy }: ContactInput): { contacts: Contacts; touched: MapObject[] } {
  const contacts = new Map<string, Contact>()
  const present = objects.filter((object) => isPresent(object, objectTypes))
  for (const object of present) {
    if (occupiesCell(object, objectTypes, player.tileX, player.tileY)) contacts.set(object.id, 'on')
    else if (object === blockedBy || (previous.get(object.id) === 'against' && isBeside(player.collisionBox, object, objectTypes, tileSize))) {
      contacts.set(object.id, 'against')
    }
  }
  return { contacts, touched: present.filter(({ id }) => contacts.has(id) && !previous.has(id)) }
}

function isBeside(playerBox: Box, object: MapObject, objectTypes: ObjectTypes, { tileWidth, tileHeight }: TileSize): boolean {
  const objectType = typeOfObject(object, objectTypes)
  if (!objectType) return false
  const span = objectSpan(objectType)
  return areBoxesTouching(playerBox, {
    x: object.x * tileWidth, y: object.y * tileHeight, width: span.x * tileWidth, height: span.y * tileHeight,
  })
}

/** Whether two boxes overlap or have a gap of less than 1 px. The player stops up to 1 px before an obstacle. */
function areBoxesTouching(a: Box, b: Box): boolean {
  return a.x < b.x + b.width + 1 && b.x < a.x + a.width + 1 && a.y < b.y + b.height + 1 && b.y < a.y + a.height + 1
}
