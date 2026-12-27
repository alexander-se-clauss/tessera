import type { GameMap } from '../../model/types'
import { tileAssetKey, type WaterTiles } from './types'

type Cell = { x: number; y: number }

/** The cells of the maps with a painted water tile. A map keeps its tiles for the whole game, so each one is read only once. */
export class WaterCells {
  private readonly waterTiles: WaterTiles
  private readonly cells = new WeakMap<GameMap, ReadonlySet<number>>()

  constructor(waterTiles: WaterTiles = new Set()) {
    this.waterTiles = waterTiles
  }

  has(map: GameMap, { x, y }: Cell): boolean {
    return x >= 0 && x < map.width && y >= 0 && y < map.height && this.cellsOf(map).has(y * map.width + x)
  }

  private cellsOf(map: GameMap): ReadonlySet<number> {
    const known = this.cells.get(map)
    if (known) return known
    const painted = map.layers.filter(({ type }) => type !== 'event' && type !== 'collision').flatMap(({ tiles }) => tiles)
    const cells = new Set(painted.flatMap(({ x, y, tilesetId, tileIndex }) => {
      const key = tileAssetKey(tilesetId, tileIndex)
      return key && this.waterTiles.has(key) ? [y * map.width + x] : []
    }))
    this.cells.set(map, cells)
    return cells
  }
}
