import { getSpriteFrameSourceRect, type SpriteFrame } from './sprite'

/** The axis along which a side is reflected. X swaps left and right, Y swaps up and down. */
export type MirrorAxis = 'x' | 'y'

export type Size = { width: number; height: number }

/** A picture beside the pose of a step or the frame of a state, such as held art. */
export type SpritePart = {
  /** The sprite whose image the frame is cut from. Null is the sprite that owns the action or the state. */
  spriteId: number | null
  frame: SpriteFrame
  /** Upper left corner of the art, relative to the upper left corner of the base frame. Can be negative. */
  offsetX: number
  offsetY: number
  /** Relative to the pose or the frame. Of several parts on the same side, a later one is in front of an earlier one. */
  order: 'front' | 'back'
  /** Shows the art mirrored, at the same place. */
  flip?: boolean
  /** Shows the art upside down, at the same place. */
  flipY?: boolean
}

/** A frame with its place relative to the upper left corner of the unmirrored base frame. */
export type PlacedFrame = {
  frame: SpriteFrame
  x: number
  y: number
  mirrorX: boolean
  mirrorY?: boolean
  /** More pictures that belong to the frame. */
  parts?: PlacedPart[]
}

export type PlacedPart = Omit<PlacedFrame, 'parts'> & Pick<SpritePart, 'spriteId' | 'order'>

/** Reflects a span of one axis about the centerline of the base frame. */
export function mirrorSpan(start: number, length: number, baseFrameLength: number): number {
  return baseFrameLength - start - length
}

/** Reflects an area about the centerline of the base frame. Without an axis, it stays as it is. */
export function mirrorRect<T extends Size & { x: number; y: number }>(rect: T, axis: MirrorAxis | null, baseFrame: Size): T {
  if (axis === 'x') return { ...rect, x: mirrorSpan(rect.x, rect.width, baseFrame.width) }
  return axis === 'y' ? { ...rect, y: mirrorSpan(rect.y, rect.height, baseFrame.height) } : rect
}

/** Where a part is drawn. A mirrored side reflects its area about the base frame. A flipped part that is mirrored looks like the original. */
export function placePart({ frame, offsetX, offsetY, flip = false, flipY = false, spriteId, order }: SpritePart, axis: MirrorAxis | null, baseFrame: Size): PlacedPart {
  const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  const { x, y } = mirrorRect({ x: offsetX, y: offsetY, width, height }, axis, baseFrame)
  const mirrorY = flipY !== (axis === 'y')
  return { frame, x, y, mirrorX: flip !== (axis === 'x'), ...(mirrorY && { mirrorY }), spriteId, order }
}
