import type { MapObject } from '../../model/types'
import type { Point } from './actionReach'

type Cue = { kind: 'hit' | 'blocked'; point: Point; age: number }

const CUE_DURATION = 0.16
const FLASH_DURATION = 0.24
const FLASH_INTERVAL = 0.06
/** Pixels of the right lower quarter at the start and at the end. The other quarters mirror them. */
const SHAPES: Record<Cue['kind'], { color: string; frames: Array<Array<[x: number, y: number]>> }> = {
  // A star that grows.
  hit: { color: '#fff3b0', frames: [[[0, 0], [1, 0], [0, 1], [2, 0], [0, 2]], [[3, 0], [4, 0], [0, 3], [0, 4], [2, 2], [3, 3]]] },
  // Two small sparks on each side.
  blocked: { color: '#9aa6b5', frames: [[[0, 0], [1, 1]], [[1, 1], [2, 2]]] },
}

/** Short pictures that show what an action has reached. They change neither the time nor the rules of the game. */
export class ContactCues {
  private cues: Cue[] = []
  private readonly flashes = new Map<MapObject, number>()

  get isEmpty(): boolean {
    return this.cues.length === 0
  }

  add(kind: Cue['kind'], point: Point): void {
    this.cues.push({ kind, point, age: 0 })
  }

  /** Lets a damaged object blink. */
  flash(object: MapObject): void {
    this.flashes.set(object, FLASH_DURATION)
  }

  /** Whether the object is just not drawn, because it blinks. */
  isHidden(object: MapObject): boolean {
    const left = this.flashes.get(object)
    return left !== undefined && Math.ceil(left / FLASH_INTERVAL) % 2 === 0
  }

  update(dt: number): void {
    for (const cue of this.cues) cue.age += dt
    this.cues = this.cues.filter(({ age }) => age < CUE_DURATION)
    for (const [object, left] of this.flashes) {
      if (left > dt) this.flashes.set(object, left - dt)
      else this.flashes.delete(object)
    }
  }

  clear(): void {
    this.cues = []
    this.flashes.clear()
  }

  draw(ctx: CanvasRenderingContext2D, camera: Point): void {
    for (const { kind, point, age } of this.cues) {
      const { color, frames } = SHAPES[kind]
      const x = Math.round(point.x - camera.x)
      const y = Math.round(point.y - camera.y)
      ctx.fillStyle = color
      for (const [dx, dy] of frames[Math.min(frames.length - 1, Math.floor((age / CUE_DURATION) * frames.length))]) {
        for (const [left, top] of [[x + dx, y + dy], [x - 1 - dx, y + dy], [x + dx, y - 1 - dy], [x - 1 - dx, y - 1 - dy]]) ctx.fillRect(left, top, 1, 1)
      }
    }
  }
}
