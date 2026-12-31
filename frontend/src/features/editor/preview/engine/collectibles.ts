import { ruledTransitions } from '../../model/objectTransitions'
import type { MapObject } from '../../model/types'
import { addInventoryItem, type Received } from './inventory'
import { type Box, isPresent, type ObjectTypes, type TileSize, typeOfObject } from './mapObjects'
import type { PlayerState } from './PlayerState'

const MAX_HITBOX_SIZE = 8

/** The topmost object that the player collects by walking over it. */
export function findCollectible(objects: MapObject[], objectTypes: ObjectTypes, playerBox: Box, tileSize: TileSize): MapObject | undefined {
  return [...objects].reverse().find((object) => (
    isPresent(object, objectTypes) &&
    object.properties.interaction?.type === 'collect' &&
    boxesOverlap(playerBox, collectibleHitbox(object, tileSize)) &&
    !ruledTransitions(object, typeOfObject(object, objectTypes)).some(({ condition }) => condition === 'on_interact')
  ))
}

/** Gives the item to the player. Returns the trigger that the object sends and what the player has received, or null if it cannot be collected. */
export function collectReward(object: MapObject, state: PlayerState, inventoryScope: number): { triggerId: string | undefined; received: Received | null } | null {
  const { interaction } = object.properties
  if (interaction?.type !== 'collect') return null

  const { lootType, lootAmount = 1, itemId, triggerId } = interaction
  const received = addInventoryItem(state, inventoryScope, lootType, lootAmount, itemId)
  return { triggerId, received }
}

/** In the middle of the first cell of the object. */
function collectibleHitbox(object: MapObject, { tileWidth, tileHeight }: TileSize): Box {
  const size = Math.min(MAX_HITBOX_SIZE, tileWidth, tileHeight)
  return {
    x: object.x * tileWidth + (tileWidth - size) / 2,
    y: object.y * tileHeight + (tileHeight - size) / 2,
    width: size,
    height: size,
  }
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}
