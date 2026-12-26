import type { CollisionBox } from '../../model/types'

export const speedLimits = { min: 0.1, max: 20 }
export const fallbackSpeed = 3
/** The same limits as `CollisionBoxRequest` in the backend. */
const maxPixels = 256
const minPixels = { collisionWidth: 1, collisionHeight: 1, collisionOffsetX: 0, collisionOffsetY: 0 }
const defaultWidth = 12
const defaultHeight = 10

export type CollisionField = keyof typeof minPixels
/** The collision box as the text of its fields. */
export type CollisionForm = Record<CollisionField, string>
export type CollisionErrors = Partial<Record<CollisionField, string>>

/** Fields that cannot be saved as they are shown. Everything else is saved unchanged. */
export function collisionErrors(form: CollisionForm): CollisionErrors {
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

export type CollisionArea = { width: number; height: number; offsetX: number; offsetY: number }
/** The sides of the box that are dragged: -1 is left or top, 1 is right or bottom, and 0 is neither. */
export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)))

/** Moves one side and keeps the opposite one. The result has whole pixels within the limits. */
function resizeAxis(offset: number, size: number, side: Handle['x'], distance: number) {
  if (side === 1) return { offset, size: clamp(size + distance, 1, maxPixels) }
  if (side === 0) return { offset, size }
  const end = offset + size
  const start = clamp(offset + distance, Math.max(0, end - maxPixels), Math.min(maxPixels, end - 1))
  return { offset: start, size: end - start }
}

/** The box after a handle was dragged by a distance in pixels of the sprite. */
export function resizeCollisionBox(box: CollisionArea, handle: Handle, distanceX: number, distanceY: number): CollisionArea {
  const x = resizeAxis(box.offsetX, box.width, handle.x, distanceX)
  const y = resizeAxis(box.offsetY, box.height, handle.y, distanceY)
  return { width: x.size, height: y.size, offsetX: x.offset, offsetY: y.offset }
}

/** All four fields, so that they show what the preview shows. */
export function collisionBoxToForm({ width, height, offsetX, offsetY }: CollisionArea): CollisionForm {
  return { collisionWidth: String(width), collisionHeight: String(height), collisionOffsetX: String(offsetX), collisionOffsetY: String(offsetY) }
}

export function clampSpeed(value: string) {
  const speed = Number.parseFloat(value)
  return Number.isNaN(speed) ? fallbackSpeed : Math.max(speedLimits.min, Math.min(speedLimits.max, speed))
}

export const speedText = (speed: number) => `${speed.toFixed(1)} tiles/s`

export function storedBoxToForm({ width, height, offsetX, offsetY }: CollisionBox): CollisionForm {
  return collisionBoxToForm({ width, height, offsetX: offsetX ?? 0, offsetY: offsetY ?? 0 })
}

export function formToCollisionBox(form: CollisionForm): CollisionArea {
  return {
    width: pixels(form.collisionWidth, defaultWidth, minPixels.collisionWidth),
    height: pixels(form.collisionHeight, defaultHeight, minPixels.collisionHeight),
    offsetX: pixels(form.collisionOffsetX, 0, minPixels.collisionOffsetX),
    offsetY: pixels(form.collisionOffsetY, 0, minPixels.collisionOffsetY),
  }
}
