import type { PlayerConfig } from '../../model/types'

export const speedLimits = { min: 0.1, max: 20 }
/** The same limits as `CollisionBoxRequest` in the backend. */
const maxPixels = 256
const minPixels = { collisionWidth: 1, collisionHeight: 1, collisionOffsetX: 0, collisionOffsetY: 0 }
const defaultWidth = 12
const defaultHeight = 10
export const fallbackSpeed = 3

export function defaultPlayerForm(spriteId: number | '' = '') {
  return {
    spriteId,
    moveSpeed: '3.5',
    collisionWidth: String(defaultWidth),
    collisionHeight: String(defaultHeight),
    collisionOffsetX: '2',
    collisionOffsetY: '6',
    mirrorLeftToRight: false,
    mirrorRightToLeft: false,
  }
}

export type PlayerConfigForm = ReturnType<typeof defaultPlayerForm>

export function configToForm(config: PlayerConfig): PlayerConfigForm {
  const { collisionBox, mirrorMovements } = config
  return {
    spriteId: config.spriteId,
    moveSpeed: String(config.moveSpeed),
    collisionWidth: String(collisionBox.width),
    collisionHeight: String(collisionBox.height),
    collisionOffsetX: String(collisionBox.offsetX ?? 0),
    collisionOffsetY: String(collisionBox.offsetY ?? 0),
    mirrorLeftToRight: mirrorMovements?.leftToRight ?? false,
    mirrorRightToLeft: mirrorMovements?.rightToLeft ?? false,
  }
}

type CollisionField = keyof typeof minPixels
export type CollisionErrors = Partial<Record<CollisionField, string>>

/** Fields that cannot be saved as they are shown. Everything else is saved unchanged. */
export function collisionErrors(form: PlayerConfigForm): CollisionErrors {
  const errors: CollisionErrors = {}
  for (const field of Object.keys(minPixels) as CollisionField[]) {
    const value = Number(form[field])
    const isValid = form[field].trim() !== '' && Number.isInteger(value) && value >= minPixels[field] && value <= maxPixels
    if (!isValid) errors[field] = `Whole number, ${minPixels[field]} to ${maxPixels}`
  }
  return errors
}

/** Corrects a value for the preview. Only valid values are saved. */
function pixels(value: string, fallback: number, min: number) {
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? fallback : Math.max(min, Math.min(maxPixels, parsed))
}

export function playerSpeed(value: string) {
  const speed = Number.parseFloat(value)
  return Number.isNaN(speed) ? fallbackSpeed : Math.max(speedLimits.min, Math.min(speedLimits.max, speed))
}

export function formToConfig(form: PlayerConfigForm, spriteId: number) {
  return {
    spriteId,
    moveSpeed: playerSpeed(form.moveSpeed),
    collisionBox: {
      width: pixels(form.collisionWidth, defaultWidth, minPixels.collisionWidth),
      height: pixels(form.collisionHeight, defaultHeight, minPixels.collisionHeight),
      offsetX: pixels(form.collisionOffsetX, 0, minPixels.collisionOffsetX),
      offsetY: pixels(form.collisionOffsetY, 0, minPixels.collisionOffsetY),
    },
    mirrorMovements: { leftToRight: form.mirrorLeftToRight, rightToLeft: form.mirrorRightToLeft },
  } satisfies PlayerConfig
}
