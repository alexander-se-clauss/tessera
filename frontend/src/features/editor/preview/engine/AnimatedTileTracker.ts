import { compareSlots, slotKey, slotOfTile, type SlotPosition } from '../../model/tileSlots'
import type { ComposedTileMetadata } from '../../model/types'
import type { AnimatedTileset } from './types'

export interface AnimatedTileState {
  baseCol: number
  baseRow: number
  frameSlots: SlotPosition[]
  frameCount: number
  frameDuration: number
  currentFrame: number
  timer: number
}

export class AnimatedTileTracker {
  private readonly animatedTiles = new Map<string, AnimatedTileState>()
  private readonly columnsByTilesetId = new Map<number, number>()

  constructor(tilesets: AnimatedTileset[]) {
    for (const tileset of tilesets) {
      this.columnsByTilesetId.set(tileset.id, Math.max(1, tileset.columns))

      const coveredFrameSlots = new Set<string>()
      for (const [slot, metadata] of Object.entries(tileset.tileMap ?? {}).sort(([left], [right]) => compareSlots(left, right))) {
        if (coveredFrameSlots.has(slot)) continue
        if (!metadata.animated || !metadata.frameCount || metadata.frameCount <= 1) {
          continue
        }

        // Not `slotPosition`, which reads an invalid slot as 0,0.
        const [baseCol, baseRow] = slot.split(',').map(Number)
        if (!Number.isFinite(baseCol) || !Number.isFinite(baseRow)) {
          continue
        }

        const frameSlots = animationFrameSlots({ col: baseCol, row: baseRow }, metadata, tileset.columns)
        this.animatedTiles.set(`${tileset.id}:${slotKey(baseCol, baseRow)}`, {
          baseCol,
          baseRow,
          frameSlots,
          frameCount: metadata.frameCount,
          frameDuration: metadata.frameDuration && metadata.frameDuration > 0 ? metadata.frameDuration : 120,
          currentFrame: 0,
          timer: 0,
        })
        for (const { col, row } of frameSlots.slice(1)) coveredFrameSlots.add(slotKey(col, row))
      }
    }
  }

  update(dtMs: number): void {
    for (const state of this.animatedTiles.values()) {
      state.timer += dtMs
      while (state.timer >= state.frameDuration) {
        state.timer -= state.frameDuration
        state.currentFrame = (state.currentFrame + 1) % state.frameCount
      }
    }
  }

  getState(tilesetId: number, key: string): AnimatedTileState | null {
    return this.animatedTiles.get(`${tilesetId}:${key}`) ?? null
  }

  resolveTileIndex(tilesetId: number | null, tileIndex: number): number {
    if (tilesetId == null) return tileIndex
    const columns = this.columnsByTilesetId.get(tilesetId)
    if (!columns) return tileIndex

    const state = this.getState(tilesetId, slotOfTile(tileIndex, columns))
    if (!state) return tileIndex

    const slot = state.frameSlots[state.currentFrame] ?? state.frameSlots[0]
    return slot.row * columns + slot.col
  }
}

/** The saved slots of the frames, else the tiles to the right in the same row. */
function animationFrameSlots({ col, row }: SlotPosition, metadata: ComposedTileMetadata, columns: number): SlotPosition[] {
  if (metadata.frameSlots?.length) return metadata.frameSlots
  const frameCount = Math.max(1, Number(metadata.frameCount ?? 1))
  const slots: SlotPosition[] = []
  for (let frame = 0; frame < frameCount && col + frame < Math.max(1, columns); frame += 1) {
    slots.push({ col: col + frame, row })
  }
  return slots
}
