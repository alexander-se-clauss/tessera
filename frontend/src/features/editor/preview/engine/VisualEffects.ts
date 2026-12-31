import { type ActorImages, drawFrame, type SpriteImage } from '../../model/actionDrawing'
import type { SpriteDefinition } from '../../model/sprite'
import type { PlacedFrame } from '../../model/spritePlacement'
import { baseFrameOf, frameAt } from '../../model/spriteAnimation'
import { effectFrames, effectOrigin, type VisualEffect } from '../../model/visualEffects'
import type { Rect } from '../../model/itemActions'
import type { Point } from './actionReach'

type EffectSprite = { sprite: SpriteDefinition; image: SpriteImage }

export type EffectSprites = ReadonlyMap<number, EffectSprite>

type ActiveEffect = EffectSprite & {
  frames: PlacedFrame[]
  /** Upper left corner of the base frame, in the pixels of the map. */
  origin: Point
  /** In milliseconds, like the durations of the frames. */
  elapsed: number
}

/** The visual effects that are shown at the moment. Each one plays once. They change nothing in the game. */
export class VisualEffects {
  private active: ActiveEffect[] = []
  private readonly sprites: EffectSprites
  private readonly partImages: ActorImages['held']

  constructor(sprites: EffectSprites = new Map()) {
    this.sprites = sprites
    this.partImages = new Map([...sprites].map(([id, { image }]) => [id, image]))
  }

  get isEmpty(): boolean {
    return this.active.length === 0
  }

  /** `origin` is where the effect happens, in the pixels of the map. An effect without usable art is left out. */
  play({ spriteId, stateId, offsetX, offsetY }: VisualEffect, origin: Point): void {
    const source = this.sprites.get(spriteId)
    const frames = source ? effectFrames(source.sprite, stateId) : []
    if (!source || frames.length === 0) return
    this.active.push({ ...source, frames, origin: { x: origin.x + offsetX, y: origin.y + offsetY }, elapsed: 0 })
  }

  /** With its base frame in the middle of the bounds of something. */
  playOn(effect: VisualEffect, bounds: Rect): void {
    const source = this.sprites.get(effect.spriteId)
    if (source) this.play(effect, effectOrigin(bounds, source.sprite))
  }

  update(dt: number): void {
    for (const effect of this.active) effect.elapsed += dt * 1000
    this.active = this.active.filter(({ frames, elapsed }) => frameAt(frames, elapsed) !== null)
  }

  clear(): void {
    this.active = []
  }

  /** The latest effect is in front. */
  draw(ctx: CanvasRenderingContext2D, camera: Point): void {
    for (const { sprite, image, frames, origin, elapsed } of this.active) {
      const placed = frameAt(frames, elapsed)
      if (!placed) continue
      drawFrame(ctx, placed, {
        images: { sprite: image, held: this.partImages }, baseFrame: baseFrameOf(sprite), origin: { x: origin.x - camera.x, y: origin.y - camera.y },
      })
    }
  }
}
