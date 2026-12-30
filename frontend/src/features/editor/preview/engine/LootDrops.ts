import type { DialogItem } from '../../model/dialog'
import type { Drop } from '../../model/drops'
import type { Rect } from '../../model/itemActions'
import { areOverlapping } from './boxes'
import { drawHudIcon, HUD_ICONS, type HudIconImages } from './hudIcons'
import type { TileSize } from './mapObjects'

type Point = { x: number; y: number }
type Cell = Point

/** Something that lies on the map until the player leaves it. */
export type Pickup = { drop: Drop; box: Rect }

/** In pixels, like the largest icon. */
const PICKUP_SIZE = 8

/** The pickups on the current map. They are not objects of the map, so they never block, and no reset brings them back. */
export class LootDrops {
  private pickups: Pickup[] = []

  get all(): readonly Pickup[] {
    return this.pickups
  }

  add(drop: Drop, center: Point): void {
    this.pickups.push({ drop, box: pickupBox(center) })
  }

  /** Takes away everything that the box overlaps, and returns it. */
  collect(box: Rect): Drop[] {
    const collected = this.pickups.filter((pickup) => areOverlapping(pickup.box, box))
    if (collected.length > 0) this.pickups = this.pickups.filter((pickup) => !collected.includes(pickup))
    return collected.map(({ drop }) => drop)
  }

  clear(): void {
    this.pickups = []
  }

  draw(ctx: CanvasRenderingContext2D, camera: Point, icons: HudIconImages): void {
    for (const { drop, box } of this.pickups) {
      const name = drop.type === 'heart' ? 'fullHeart' : 'rupee'
      const { width, height } = HUD_ICONS[name]
      drawHudIcon(ctx, name, Math.round(box.x + (box.width - width) / 2 - camera.x), Math.round(box.y + (box.height - height) / 2 - camera.y), icons)
    }
  }
}

/** What the player gets. Health is counted in half hearts. */
export const lootReward = (drop: Drop): DialogItem => (drop.type === 'heart' ? { itemType: 'heart', amount: 2 } : { itemType: 'rupee', amount: drop.amount })

const pickupBox = ({ x, y }: Point): Rect => ({ x: x - PICKUP_SIZE / 2, y: y - PICKUP_SIZE / 2, width: PICKUP_SIZE, height: PICKUP_SIZE })

type Surroundings = {
  /** All boxes and points are in pixels. */
  player: Rect
  tileSize: TileSize
  /** Whether the player can stand at a point. False outside of the map. */
  isFree: (point: Point) => boolean
}

/**
 * The middle of the source. If something solid is left there, a cell beside it that the player can walk to, but not the
 * one where the player stands if there is another one. Without such a cell, for example across water, the nearest free one.
 */
export function placeForLoot(source: Rect, { player, tileSize: { tileWidth, tileHeight }, isFree }: Surroundings): Point {
  const middle = middleOf(source)
  if (isFree(middle)) return middle
  const centerOf = ({ x, y }: Cell): Point => ({ x: (x + 0.5) * tileWidth, y: (y + 0.5) * tileHeight })
  const cellOf = ({ x, y }: Point): Cell => ({ x: Math.floor(x / tileWidth), y: Math.floor(y / tileHeight) })
  const start = middleOf(player)
  const distance = ({ x, y }: Point) => Math.hypot(x - start.x, y - start.y)

  const first = cellOf(source)
  const last = { x: Math.ceil((source.x + source.width) / tileWidth) - 1, y: Math.ceil((source.y + source.height) / tileHeight) - 1 }
  const beside: Cell[] = []
  for (let y = first.y - 1; y <= last.y + 1; y += 1) {
    for (let x = first.x - 1; x <= last.x + 1; x += 1) beside.push({ x, y })
  }
  const free = beside.filter((cell) => isFree(centerOf(cell))).sort((a, b) => distance(centerOf(a)) - distance(centerOf(b)))
  const reachable = reachableCells(cellOf(start), free, (cell) => isFree(centerOf(cell)))
  const isUnderPlayer = (cell: Cell) => areOverlapping(pickupBox(centerOf(cell)), player)
  const chosen = reachable.find((cell) => !isUnderPlayer(cell)) ?? reachable[0] ?? free[0]
  return chosen ? centerOf(chosen) : middle
}

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 })

/** Those of the cells to which a way of free cells leads. */
function reachableCells(start: Cell, targets: Cell[], isFree: (cell: Cell) => boolean): Cell[] {
  const keyOf = ({ x, y }: Cell) => `${x},${y}`
  const seen = new Set([keyOf(start)])
  const open = [start]
  for (let cell = open.pop(); cell; cell = open.pop()) {
    const { x, y } = cell
    for (const next of [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }]) {
      if (seen.has(keyOf(next)) || !isFree(next)) continue
      seen.add(keyOf(next))
      open.push(next)
    }
  }
  return targets.filter((cell) => seen.has(keyOf(cell)))
}
