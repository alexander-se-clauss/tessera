import { getSpriteFrameSourceRect } from './sprite'
import type { PlacedFrame, ResolvedVisualStep, Size } from './spriteActions'

export type SpriteImage = HTMLImageElement | HTMLCanvasElement

/** The images of an actor, without their blocked colors. */
export type ActorImages = {
  sprite: SpriteImage
  /** Images of other sprites that held art is cut from, by sprite ID. */
  held: ReadonlyMap<number, SpriteImage>
}

export type HeldArtProblem = 'missing_image' | 'outside_image'

type Point = { x: number; y: number }

/** Draws a frame at its place relative to `origin`. The context stays as it was. */
export function drawPlacedFrame(ctx: CanvasRenderingContext2D, image: SpriteImage, placed: PlacedFrame, baseFrame: Size, origin: Point): void {
  const { x, y, width, height } = getSpriteFrameSourceRect(placed.frame, baseFrame.width, baseFrame.height)
  const left = Math.round(origin.x) + placed.x
  const top = Math.round(origin.y) + placed.y

  ctx.imageSmoothingEnabled = false
  if (placed.mirrorX || placed.mirrorY) {
    ctx.save()
    ctx.translate(left + (placed.mirrorX ? width : 0), top + (placed.mirrorY ? height : 0))
    ctx.scale(placed.mirrorX ? -1 : 1, placed.mirrorY ? -1 : 1)
    ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
    ctx.restore()
  } else {
    ctx.drawImage(image, x, y, width, height, left, top, width, height)
  }
}

/** A placed frame with the image it is cut from. A step shows a list of them, from back to front. */
export type FramePart = PlacedFrame & {
  /** The sprite whose image is used. Null is the sprite of the actor. */
  spriteId: number | null
}

/** Draws parts in their order. A part without an image is left out. */
export function drawParts(ctx: CanvasRenderingContext2D, parts: FramePart[], { images, baseFrame, origin }: { images: ActorImages; baseFrame: Size; origin: Point }): void {
  for (const part of parts) {
    const image = partImage(part, images)
    if (image) drawPlacedFrame(ctx, image, part, baseFrame, origin)
  }
}

/** What a step shows, from back to front: the pose, or `idle` without one, and the held art that can be shown. */
function stepParts({ body, held }: Pick<ResolvedVisualStep, 'body' | 'held'>, idle: PlacedFrame | null, images: ActorImages, baseFrame: Size): FramePart[] {
  const pose = body ?? idle
  const parts: FramePart[] = pose ? [{ ...pose, spriteId: null }] : []
  if (!held || heldArtProblem(held, images, baseFrame) !== null) return parts
  return held.order === 'back' ? [held, ...parts] : [...parts, held]
}

/**
 * Draws one step of an action: the pose, and the held art behind or in front of it. `origin` is the upper left corner
 * of the base frame. `idle` replaces a missing pose. Held art that cannot be shown is left out, see `heldArtProblem`.
 */
export function drawActionStep(
  ctx: CanvasRenderingContext2D,
  step: Pick<ResolvedVisualStep, 'body' | 'held'>,
  { images, idle, baseFrame, origin }: { images: ActorImages; idle: PlacedFrame | null; baseFrame: Size; origin: Point },
): void {
  drawParts(ctx, stepParts(step, idle, images, baseFrame), { images, baseFrame, origin })
}

/** Why held art cannot be shown, or null if it can. */
export function heldArtProblem(held: NonNullable<ResolvedVisualStep['held']>, images: ActorImages, baseFrame: Size): HeldArtProblem | null {
  const image = partImage(held, images)
  if (!image) return 'missing_image'
  const { x, y, width, height } = getSpriteFrameSourceRect(held.frame, baseFrame.width, baseFrame.height)
  const size = imageSize(image)
  return x >= size.width || y >= size.height || x + width <= 0 || y + height <= 0 ? 'outside_image' : null
}

/** Whether all held art can be shown. Without it, an action would have an effect that nobody can see. */
export function canShowHeldArt(steps: Array<Pick<ResolvedVisualStep, 'held'>>, images: ActorImages, baseFrame: Size): boolean {
  return steps.every(({ held }) => !held || heldArtProblem(held, images, baseFrame) === null)
}

function partImage({ spriteId }: { spriteId: number | null }, images: ActorImages): SpriteImage | undefined {
  return spriteId === null ? images.sprite : images.held.get(spriteId)
}

export function imageSize(image: SpriteImage): Size {
  return image instanceof HTMLImageElement ? { width: image.naturalWidth, height: image.naturalHeight } : { width: image.width, height: image.height }
}
