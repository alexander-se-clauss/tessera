import type { MapObject } from '../../model/types'
import { isPresent, type ObjectTypes, occupiesCell, typeOfObject } from './mapObjects'
import type { PlayerEntity } from './PlayerEntity'
import type { PlayerState } from './PlayerState'
import { readNumberProperty } from './readProperty'

/** The first hazard in the cell. */
export function hazardAt(objects: MapObject[], objectTypes: ObjectTypes, x: number, y: number): MapObject | undefined {
  return objects.find((object) => (
    isPresent(object, objectTypes) &&
    typeOfObject(object, objectTypes)?.category === 'hazard' &&
    occupiesCell(object, objectTypes, x, y)
  ))
}

/** Half hearts that the player loses now, or null without a hazard. The first hazard in the cell of the player counts. */
export function hazardDamage(objects: MapObject[], objectTypes: ObjectTypes, player: Pick<PlayerEntity, 'tileX' | 'tileY' | 'invincibleTimer'>): number | null {
  if (player.invincibleTimer > 0) return null
  const hazard = hazardAt(objects, objectTypes, player.tileX, player.tileY)
  return hazard ? readNumberProperty(hazard.properties, 'damageHalfHearts') ?? 1 : null
}

/** Applies the damage and makes the player invincible for a short time. Returns whether the player died. */
export function hurtPlayer(player: { invincibleTimer: number; readonly INVINCIBLE_DURATION: number }, state: PlayerState, damage: number): boolean {
  state.takeDamage(damage)
  player.invincibleTimer = player.INVINCIBLE_DURATION
  return state.isDead()
}
