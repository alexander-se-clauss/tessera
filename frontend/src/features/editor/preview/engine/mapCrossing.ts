import type { ObjectType } from '../../model/types'
import type { Rect } from '../../model/itemActions'
import { areOverlapping } from './boxes'
import { CollisionMap } from './CollisionMap'
import type { InputHandler } from './InputHandler'
import type { Box } from './mapObjects'
import { ObjectCollisionMap } from './ObjectCollisionMap'
import type { PlayerEntity } from './PlayerEntity'
import type { LoadedMap, ScreenTransitionDirection, TileHitboxMap } from './types'

type Position = { x: number; y: number }
type MapSize = Pick<LoadedMap, 'width' | 'height' | 'tileWidth' | 'tileHeight'>

/** Where the player leaves the map now, or null. The player must be at the border and walk towards it. */
export function crossingDirection(input: Pick<InputHandler, 'isDown'>, playerBox: Box, map: MapSize): ScreenTransitionDirection | null {
  const direction = requestedDirection(input)
  return direction && isAtBorder(direction, playerBox, map) ? direction : null
}

/** Position of the collision box on the next map: at the opposite border, in the same row or column of pixels. */
export function entryPosition(direction: ScreenTransitionDirection, playerBox: Box, toMap: MapSize): Position {
  switch (direction) {
    case 'east':
      return { x: 0, y: playerBox.y }
    case 'west':
      return { x: toMap.width * toMap.tileWidth - playerBox.width, y: playerBox.y }
    case 'south':
      return { x: playerBox.x, y: 0 }
    case 'north':
      return { x: playerBox.x, y: toMap.height * toMap.tileHeight - playerBox.height }
  }
}

/** Whether the player fits on the map at the position, without overlapping a solid tile, an object or another actor. */
export function canEnter(
  player: Pick<PlayerEntity, 'collisionWidth' | 'collisionHeight' | 'isBlockedAt'>,
  { x, y }: Position,
  map: LoadedMap,
  tileHitboxes: TileHitboxMap,
  objectTypes: Map<string, ObjectType>,
  others: ReadonlyArray<{ collisionBox: Rect }> = [],
): boolean {
  if (x < 0 || x + player.collisionWidth > map.width * map.tileWidth) return false
  if (y < 0 || y + player.collisionHeight > map.height * map.tileHeight) return false
  const box = { x, y, width: player.collisionWidth, height: player.collisionHeight }
  if (others.some(({ collisionBox }) => areOverlapping(box, collisionBox))) return false
  return !player.isBlockedAt(x, y, new CollisionMap(map, tileHitboxes), new ObjectCollisionMap(map.objects ?? [], objectTypes))
}

/** Like the movement of the player: horizontal before vertical, right before left and down before up. */
function requestedDirection(input: Pick<InputHandler, 'isDown'>): ScreenTransitionDirection | null {
  if (input.isDown('d')) return 'east'
  if (input.isDown('a')) return 'west'
  if (input.isDown('s')) return 'south'
  if (input.isDown('w')) return 'north'
  return null
}

function isAtBorder(direction: ScreenTransitionDirection, { x, y, width, height }: Box, map: MapSize): boolean {
  switch (direction) {
    case 'east':
      return x + width >= map.width * map.tileWidth
    case 'west':
      return x <= 0
    case 'south':
      return y + height >= map.height * map.tileHeight
    case 'north':
      return y <= 0
  }
}
