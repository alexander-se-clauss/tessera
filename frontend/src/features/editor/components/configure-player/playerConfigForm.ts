import type { PlayerConfig } from '../../model/types'

export const speedLimits = { min: 0.1, max: 20 }
/** The same limits as `CollisionBoxRequest` in the backend. */
const maxPixels = 256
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
      width: pixels(form.collisionWidth, defaultWidth, 1),
      height: pixels(form.collisionHeight, defaultHeight, 1),
      offsetX: pixels(form.collisionOffsetX, 0, 0),
      offsetY: pixels(form.collisionOffsetY, 0, 0),
    },
    mirrorMovements: { leftToRight: form.mirrorLeftToRight, rightToLeft: form.mirrorRightToLeft },
  } satisfies PlayerConfig
}
