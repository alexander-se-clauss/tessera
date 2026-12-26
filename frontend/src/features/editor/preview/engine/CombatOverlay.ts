import type { Rect } from '../../model/itemActions'
import { type Point, presentObjects, type Reach, type ReachWorld } from './actionReach'

/** Also used by the legend. The boxes have the same colors as in "Configure Player". */
export const OVERLAY_COLORS = {
  player: '#5d9eff',
  object: '#c9d1d9',
  enemy: '#d2a8ff',
  area: '#ffb454',
  reachable: 'rgba(255,180,84,0.4)',
  covered: 'rgba(255,80,80,0.4)',
  hit: '#7ee787',
  blocked: '#ff5050',
}

/** In seconds. A step is often too short to be read. */
const RESULT_DURATION = 1.5
const DASH = 2

type Outcome = { kind: 'hit' | 'blocked'; point: Point }

/** Shows why an item hit, missed or was blocked. It only draws results of the game and never changes them. */
export class CombatOverlay {
  private isOn = false
  private area: Rect | null = null
  private reach: Reach | null = null
  private outcomes: Outcome[] = []
  private age = 0

  get isVisible(): boolean {
    return this.isOn
  }

  show(isOn: boolean): void {
    this.isOn = isOn
    this.clear()
  }

  /** Forgets the last use of an item. */
  clear(): void {
    this.area = null
    this.reach = null
    this.outcomes = []
    this.age = 0
  }

  /** A step without an active area leaves the one of the step before. */
  addReach(area: Rect | null, reach: Reach | null): void {
    if (!this.isOn || !area || !reach) return
    this.area = area
    this.reach = reach
    this.age = 0
  }

  addOutcome(kind: Outcome['kind'], point: Point): void {
    if (this.isOn) this.outcomes.push({ kind, point })
  }

  update(dt: number): void {
    if (!this.area) return
    this.age += dt
    if (this.age >= RESULT_DURATION) this.clear()
  }

  /** `ranges` are the bounds of the circles in which enemies notice the player. */
  draw(ctx: CanvasRenderingContext2D, camera: Point, playerBox: Rect, world: ReachWorld, ranges: Rect[] = []): void {
    const at = ({ x, y, width, height }: Rect): Rect => ({ x: Math.round(x - camera.x), y: Math.round(y - camera.y), width: Math.round(width), height: Math.round(height) })
    const fill = (rects: Rect[], color: string) => {
      ctx.fillStyle = color
      for (const { x, y, width, height } of rects.map(at)) ctx.fillRect(x, y, width, height)
    }

    fill(this.reach?.open ?? [], OVERLAY_COLORS.reachable)
    fill(this.reach?.covered ?? [], OVERLAY_COLORS.covered)
    for (const { rect, isSolid, reacts } of presentObjects({ id: null }, world)) {
      if (isSolid || reacts) outline(ctx, at(rect), OVERLAY_COLORS.object)
    }
    for (const { collisionBox } of world.actors ?? []) outline(ctx, at(collisionBox), OVERLAY_COLORS.enemy)
    for (const range of ranges) dottedEllipse(ctx, at(range), OVERLAY_COLORS.enemy)
    outline(ctx, at(playerBox), OVERLAY_COLORS.player)
    if (this.area) outline(ctx, at(this.area), OVERLAY_COLORS.area, true)
    for (const { kind, point } of this.outcomes) drawOutcome(ctx, kind, Math.round(point.x - camera.x), Math.round(point.y - camera.y))
  }
}

/** One pixel wide, inside of the rectangle. */
function outline(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect, color: string, isDashed = false) {
  ctx.fillStyle = color
  if (!isDashed) {
    ctx.fillRect(x, y, width, 1)
    ctx.fillRect(x, y + height - 1, width, 1)
    ctx.fillRect(x, y, 1, height)
    ctx.fillRect(x + width - 1, y, 1, height)
    return
  }
  for (let dx = 0; dx < width; dx += DASH * 2) {
    const length = Math.min(DASH, width - dx)
    ctx.fillRect(x + dx, y, length, 1)
    ctx.fillRect(x + dx, y + height - 1, length, 1)
  }
  for (let dy = 0; dy < height; dy += DASH * 2) {
    const length = Math.min(DASH, height - dy)
    ctx.fillRect(x, y + dy, 1, length)
    ctx.fillRect(x + width - 1, y + dy, 1, length)
  }
}

/** One dot for every 4 pixels of the line. */
function dottedEllipse(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect, color: string) {
  ctx.fillStyle = color
  const dots = Math.ceil((Math.PI * (width + height)) / 2 / (DASH * 2))
  for (let dot = 0; dot < dots; dot += 1) {
    const angle = (dot / dots) * 2 * Math.PI
    ctx.fillRect(Math.round(x + (width / 2) * (1 + Math.cos(angle))), Math.round(y + (height / 2) * (1 + Math.sin(angle))), 1, 1)
  }
}

/** A filled square for a hit and a cross for a block, so that the color is not the only difference. */
function drawOutcome(ctx: CanvasRenderingContext2D, kind: Outcome['kind'], x: number, y: number) {
  ctx.fillStyle = OVERLAY_COLORS[kind]
  if (kind === 'hit') {
    ctx.fillRect(x - 2, y - 2, 4, 4)
    return
  }
  for (const offset of [-2, -1, 0, 1, 2]) {
    ctx.fillRect(x + offset, y + offset, 1, 1)
    ctx.fillRect(x + offset, y - offset, 1, 1)
  }
}
