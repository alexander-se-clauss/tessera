import type { PlayerConfig } from '../../model/types'
import { defaultWalkingArea } from '../../model/walkingArea'
import { DEFAULT_PUSH_DURATION } from '../../preview/engine/blockSlide'
import { DEFAULT_INVINCIBLE_DURATION } from '../../preview/engine/hurtReaction'
import { clampSpeed, collisionBoxToForm, type CollisionForm, formToCollisionBox, storedBoxToForm } from '../actor-settings/actorForm'

/** Seconds per tile. The same limits as `PlayerConfigRequest` in the backend. */
export const pushDurationLimits = { min: 0.05, max: 2 }

/** In seconds. The same limits as `PlayerConfigRequest` in the backend. */
export const invincibleDurationLimits = { min: 0.2, max: 5 }

export function defaultPlayerForm(spriteId: number | '' = '') {
  return {
    spriteId,
    moveSpeed: '3.5',
    pushDuration: String(DEFAULT_PUSH_DURATION),
    invincibleDuration: String(DEFAULT_INVINCIBLE_DURATION),
    collisionWidth: '12',
    collisionHeight: '10',
    collisionOffsetX: '2',
    collisionOffsetY: '6',
    /** Null until it is changed. Until then, it follows the collision box. */
    walkingArea: null as CollisionForm | null,
    canSwim: false,
  }
}

export type PlayerConfigForm = ReturnType<typeof defaultPlayerForm>

export function configToForm(config: PlayerConfig): PlayerConfigForm {
  const { collisionBox } = config
  return {
    spriteId: config.spriteId,
    moveSpeed: String(config.moveSpeed),
    pushDuration: String(config.pushDuration ?? DEFAULT_PUSH_DURATION),
    invincibleDuration: String(config.invincibleDuration ?? DEFAULT_INVINCIBLE_DURATION),
    ...storedBoxToForm(collisionBox),
    walkingArea: config.walkingArea ? storedBoxToForm(config.walkingArea) : null,
    canSwim: config.canSwim ?? false,
  }
}

/** The fields of the walking area, also if it still follows the collision box. */
export function walkingAreaForm(form: PlayerConfigForm): CollisionForm {
  return form.walkingArea ?? collisionBoxToForm(defaultWalkingArea(formToCollisionBox(form)))
}

function secondsWithin(value: string, { min, max }: { min: number; max: number }, fallback: number) {
  const seconds = Number.parseFloat(value)
  return Number.isNaN(seconds) ? fallback : Math.max(min, Math.min(max, seconds))
}

export const pushDuration = (value: string) => secondsWithin(value, pushDurationLimits, DEFAULT_PUSH_DURATION)

export const invincibleDuration = (value: string) => secondsWithin(value, invincibleDurationLimits, DEFAULT_INVINCIBLE_DURATION)

export const invincibleDurationText = (seconds: number) => `${seconds.toFixed(1)} s`

export const pushDurationText = (seconds: number) => `${seconds.toFixed(2)} s/tile`

export function formToConfig(form: PlayerConfigForm, spriteId: number) {
  return {
    spriteId,
    moveSpeed: clampSpeed(form.moveSpeed),
    pushDuration: pushDuration(form.pushDuration),
    invincibleDuration: invincibleDuration(form.invincibleDuration),
    collisionBox: formToCollisionBox(form),
    ...(form.walkingArea && { walkingArea: formToCollisionBox(form.walkingArea) }),
    ...(form.canSwim && { canSwim: true }),
  } satisfies PlayerConfig
}
