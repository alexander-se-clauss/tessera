import type { TileGroup, TileRef, Tileset } from './types'

/** Identity of a tile on a composed tileset: `"col,row"`, the key of `tileMap` and the value in `tiles` of a group. */
export type SlotKey = string
export type SlotPosition = { col: number; row: number }

export function slotKey(col: number, row: number): SlotKey {
  return `${col},${row}`
}

export function slotPosition(slot: SlotKey): SlotPosition {
  const [col, row] = slot.split(',')
  return { col: Number(col) || 0, row: Number(row) || 0 }
}

/** Map cells and object types store the tile index instead of the slot. */
export function positionOfTile(tileIndex: number, columns: number): SlotPosition {
  return { col: tileIndex % columns, row: Math.floor(tileIndex / columns) }
}

export function slotOfTile(tileIndex: number, columns: number): SlotKey {
  const { col, row } = positionOfTile(tileIndex, columns)
  return slotKey(col, row)
}

export function tileOfSlot(slot: SlotKey, columns: number): number {
  const { col, row } = slotPosition(slot)
  return row * columns + col
}

/** Row by row. */
export function compareSlots(left: SlotKey, right: SlotKey): number {
  const a = slotPosition(left)
  const b = slotPosition(right)
  return a.row === b.row ? a.col - b.col : a.row - b.row
}

/** The animated tiles, row by row, for the editor and the preview. A frame of another tile has no animation of its own. */
export function tileAnimations(tileMap: Tileset['tileMap'] = {}): Array<{ slot: SlotKey; frameSlots: SlotPosition[]; frameDuration: number }> {
  const frames = new Set<SlotKey>()
  return Object.keys(tileMap).sort(compareSlots).flatMap((slot) => {
    const tile = tileMap[slot]
    if (!tile.animated || tile.frameSlots.length < 2 || frames.has(slot)) return []
    for (const { col, row } of tile.frameSlots.slice(1)) frames.add(slotKey(col, row))
    return [{ slot, frameSlots: tile.frameSlots, frameDuration: tile.frameDuration }]
  })
}

/**
 * `tileRefs` of a group has no slots of its own. It is parallel to these ones.
 * `tileRefSlots` exists after the backend appended a slot without a reference.
 */
export function refSlotsOf(group: TileGroup): SlotKey[] {
  return group.tileRefSlots ?? group.tiles ?? []
}

/** The reference of a slot. If the slot is repeated, the first one counts. */
export function refOfSlot(group: TileGroup, slot: SlotKey): TileRef | undefined {
  return group.tileRefs?.[refSlotsOf(group).indexOf(slot)]
}

/** The saved settings of a tile in its group (`metadata.tileOverrides`), stored by the ID of its reference. */
export function savedTileSettings<T extends object>(group: TileGroup, tileId: number | undefined): T | undefined {
  if (tileId == null) return undefined
  return (group.metadata?.tileOverrides as Record<string, T> | null | undefined)?.[String(tileId)]
}
