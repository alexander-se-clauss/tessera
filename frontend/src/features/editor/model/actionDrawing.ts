import { getSpriteFrameSourceRect } from './sprite'
import type { PlacedFrame, PlacedPart, ResolvedVisualStep, Size } from './spriteActions'
import { stepArt } from './spriteParts'

export type SpriteImage = HTMLImageElement | HTMLCanvasElement

/** The images of an actor, without their blocked colors. */
export type ActorImages = {
  sprite: SpriteImage
  /** Images of other sprites that parts are cut from, by sprite ID. */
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
export type FramePart = Omit<PlacedFrame, 'parts'> & {
  /** The sprite whose image is used. Null is the sprite of the actor. */
  spriteId: number | null
}

/** Draws parts in their order. A part without an image is left out. */
export function drawParts(ctx: CanvasRenderingContext2D, parts: FramePart[], { images, baseFrame, origin }: Scene): void {
  for (const part of parts) {
    const image = partImage(part, images)
    if (image) drawPlacedFrame(ctx, image, part, baseFrame, origin)
  }
}

/** The main pictures with the parts behind and in front of them. Parts that cannot be shown are left out. */
function layered(main: FramePart[], parts: PlacedPart[], images: ActorImages, baseFrame: Size): FramePart[] {
  const shown = parts.filter((part) => heldArtProblem(part, images, baseFrame) === null)
  return [...shown.filter(({ order }) => order === 'back'), ...main, ...shown.filter(({ order }) => order === 'front')]
}

/** What a frame of a state shows, from back to front. */
const frameParts = (placed: PlacedFrame, images: ActorImages, baseFrame: Size) => layered([{ ...placed, spriteId: null }], placed.parts ?? [], images, baseFrame)

type Scene = { images: ActorImages; baseFrame: Size; origin: Point }

/** Draws a frame of a state with its parts. `origin` is the upper left corner of the base frame. */
export function drawFrame(ctx: CanvasRenderingContext2D, placed: PlacedFrame, scene: Scene): void {
  drawParts(ctx, frameParts(placed, scene.images, scene.baseFrame), scene)
}

/**
 * Draws one step of an action: the pose, and the held art and other parts behind or in front of it. `origin` is the
 * upper left corner of the base frame. `idle` replaces a missing pose, with its own parts. Parts that cannot be shown
 * are left out, see `heldArtProblem`.
 */
export function drawActionStep(
  ctx: CanvasRenderingContext2D,
  step: Pick<ResolvedVisualStep, 'body' | 'held' | 'parts'>,
  { idle, ...scene }: Scene & { idle: PlacedFrame | null },
): void {
  const { images, baseFrame } = scene
  const pose = step.body ?? idle
  drawParts(ctx, layered(pose ? frameParts(pose, images, baseFrame) : [], stepArt(step), images, baseFrame), scene)
}

/** The area of a frame with all of its parts, relative to the upper left corner of the base frame. */
export function frameBounds(placed: PlacedFrame, baseFrame: Size): Size & Point {
  const areas = [placed, ...placed.parts ?? []].map(({ frame, x, y }) => ({ x, y, ...sizeOf(frame, baseFrame) }))
  const [x, y] = [Math.min(...areas.map((area) => area.x)), Math.min(...areas.map((area) => area.y))]
  return { x, y, width: Math.max(...areas.map((area) => area.x + area.width)) - x, height: Math.max(...areas.map((area) => area.y + area.height)) - y }
}

function sizeOf(frame: PlacedFrame['frame'], baseFrame: Size): Size {
  const { width, height } = getSpriteFrameSourceRect(frame, baseFrame.width, baseFrame.height)
  return { width, height }
}

/** Why held art or another part cannot be shown, or null if it can. */
export function heldArtProblem(held: PlacedPart, images: ActorImages, baseFrame: Size): HeldArtProblem | null {
  const image = partImage(held, images)
  if (!image) return 'missing_image'
  const { x, y, width, height } = getSpriteFrameSourceRect(held.frame, baseFrame.width, baseFrame.height)
  const size = imageSize(image)
  return x >= size.width || y >= size.height || x + width <= 0 || y + height <= 0 ? 'outside_image' : null
}

/** Whether all held art and other parts of the steps can be shown. Without it, an action would have an effect that nobody can see. */
export function canShowHeldArt(steps: Array<Pick<ResolvedVisualStep, 'held' | 'parts'>>, images: ActorImages, baseFrame: Size): boolean {
  return steps.every((step) => stepArt(step).every((part) => heldArtProblem(part, images, baseFrame) === null))
}

function partImage({ spriteId }: { spriteId: number | null }, images: ActorImages): SpriteImage | undefined {
  return spriteId === null ? images.sprite : images.held.get(spriteId)
}

export function imageSize(image: SpriteImage): Size {
  return image instanceof HTMLImageElement ? { width: image.naturalWidth, height: image.naturalHeight } : { width: image.width, height: image.height }
}
