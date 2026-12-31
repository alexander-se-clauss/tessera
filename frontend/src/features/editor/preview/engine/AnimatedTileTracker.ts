import { slotOfTile, tileAnimations, tileOfSlot, slotKey, type SlotPosition } from '../../model/tileSlots'
import type { AnimatedTileset } from './types'

interface AnimatedTileState {
  frameSlots: SlotPosition[]
  frameDuration: number
  currentFrame: number
  timer: number
}

export class AnimatedTileTracker {
  private readonly animatedTiles = new Map<string, AnimatedTileState>()
  private readonly columnsByTilesetId = new Map<number, number>()

  constructor(tilesets: AnimatedTileset[]) {
    for (const { id, columns, tileMap } of tilesets) {
      this.columnsByTilesetId.set(id, columns)
      for (const { slot, frameSlots, frameDuration } of tileAnimations(tileMap)) {
        this.animatedTiles.set(`${id}:${slot}`, { frameSlots, frameDuration, currentFrame: 0, timer: 0 })
      }
    }
  }

  update(dtMs: number): void {
    for (const state of this.animatedTiles.values()) {
      state.timer += dtMs
      while (state.timer >= state.frameDuration) {
        state.timer -= state.frameDuration
        state.currentFrame = (state.currentFrame + 1) % state.frameSlots.length
      }
    }
  }

  resolveTileIndex(tilesetId: number | null, tileIndex: number): number {
    if (tilesetId == null) return tileIndex
    const columns = this.columnsByTilesetId.get(tilesetId)
    if (!columns) return tileIndex
    const state = this.animatedTiles.get(`${tilesetId}:${slotOfTile(tileIndex, columns)}`)
    if (!state) return tileIndex
    const { col, row } = state.frameSlots[state.currentFrame]
    return tileOfSlot(slotKey(col, row), columns)
  }
}
