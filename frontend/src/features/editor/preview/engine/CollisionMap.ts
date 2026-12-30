import type { GameMap, TileHitbox } from '../../model/types'
import type { TileHitboxMap } from './types'
import { tileAssetKey } from './types'

/** What stands still on the cells of a map: solid tiles, the collision layer and the NPCs. */
export class CollisionMap {
  private readonly hitboxes: (TileHitbox | null)[]
  /** The cells of the NPCs. */
  private readonly npcCells: ReadonlySet<number>
  private readonly fullTile: TileHitbox
  private readonly width: number
  private readonly height: number

  /** @param passableNpcIds NPCs that do not block yet, because somebody is still in their cell */
  constructor(map: GameMap, tileHitboxMap: TileHitboxMap, passableNpcIds: ReadonlySet<string> = new Set()) {
    this.width = map.width
    this.height = map.height
    this.hitboxes = new Array<TileHitbox | null>(map.width * map.height).fill(null)

    const fullTile: TileHitbox = { offsetX: 0, offsetY: 0, width: map.tileWidth, height: map.tileHeight }
    this.fullTile = fullTile
    this.npcCells = new Set((map.npcs ?? []).filter(({ id }) => !passableNpcIds.has(id)).map(({ x, y }) => y * map.width + x))

    for (const layer of map.layers) {
      if (layer.type === 'event') continue

      for (const cell of layer.tiles) {
        if (cell.x < 0 || cell.x >= map.width || cell.y < 0 || cell.y >= map.height) continue

        if (layer.type === 'collision') {
          this.hitboxes[cell.y * map.width + cell.x] = fullTile
        } else {
          const key = tileAssetKey(cell.tilesetId, cell.tileIndex)
          const hitbox = key ? tileHitboxMap.get(key) : undefined
          if (hitbox) {
            this.hitboxes[cell.y * map.width + cell.x] = hitbox
          }
        }
      }
    }
  }

  isOutOfBounds(tileX: number, tileY: number): boolean {
    return tileX < 0 || tileX >= this.width || tileY < 0 || tileY >= this.height
  }

  /** What nobody can walk through. */
  getHitbox(tileX: number, tileY: number): TileHitbox | null {
    return this.npcCells.has(tileY * this.width + tileX) ? this.fullTile : this.getTerrain(tileX, tileY)
  }

  /** Without NPCs, for strikes and views. An NPC takes no part in a fight. */
  getTerrain(tileX: number, tileY: number): TileHitbox | null {
    return this.hitboxes[tileY * this.width + tileX]
  }
}
