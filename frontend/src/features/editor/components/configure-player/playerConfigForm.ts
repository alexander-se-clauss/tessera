import type { PlayerConfig } from '../../model/types'
import { DEFAULT_PUSH_DURATION } from '../../preview/engine/blockSlide'
import { clampSpeed, formToCollisionBox, storedBoxToForm } from '../actor-settings/actorForm'

/** Seconds per tile. The same limits as `PlayerConfigRequest` in the backend. */
export const pushDurationLimits = { min: 0.05, max: 2 }

export function defaultPlayerForm(spriteId: number | '' = '') {
  return {
    spriteId,
    moveSpeed: '3.5',
    pushDuration: String(DEFAULT_PUSH_DURATION),
    collisionWidth: '12',
    collisionHeight: '10',
    collisionOffsetX: '2',
    collisionOffsetY: '6',
  }
}

export type PlayerConfigForm = ReturnType<typeof defaultPlayerForm>

export function configToForm(config: PlayerConfig): PlayerConfigForm {
  const { collisionBox } = config
  return {
    spriteId: config.spriteId,
    moveSpeed: String(config.moveSpeed),
    pushDuration: String(config.pushDuration ?? DEFAULT_PUSH_DURATION),
    ...storedBoxToForm(collisionBox),
  }
}

export function pushDuration(value: string) {
  const seconds = Number.parseFloat(value)
  return Number.isNaN(seconds) ? DEFAULT_PUSH_DURATION : Math.max(pushDurationLimits.min, Math.min(pushDurationLimits.max, seconds))
}

export const pushDurationText = (seconds: number) => `${seconds.toFixed(2)} s/tile`

export function formToConfig(form: PlayerConfigForm, spriteId: number) {
  return {
    spriteId,
    moveSpeed: clampSpeed(form.moveSpeed),
    pushDuration: pushDuration(form.pushDuration),
    collisionBox: formToCollisionBox(form),
  } satisfies PlayerConfig
}
