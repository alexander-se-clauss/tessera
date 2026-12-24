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
  const width = Math.max(1, columns)
  return { col: tileIndex % width, row: Math.floor(tileIndex / width) }
}

export function slotOfTile(tileIndex: number, columns: number): SlotKey {
  const { col, row } = positionOfTile(tileIndex, columns)
  return slotKey(col, row)
}

export function tileOfSlot(slot: SlotKey, columns: number): number {
  const { col, row } = slotPosition(slot)
  return row * Math.max(1, columns) + col
}

/** The slot of a tile while its tileset is edited. A sheet without columns has as many as fit into its width. */
export function slotForTileIndex(tileIndex: number, tileset: Tileset): SlotKey {
  return slotOfTile(tileIndex, tileset.columns || Math.floor((tileset.composedWidth ?? 256) / Math.max(1, tileset.tileWidth)))
}

/** Row by row. */
export function compareSlots(left: SlotKey, right: SlotKey): number {
  const a = slotPosition(left)
  const b = slotPosition(right)
  return a.row === b.row ? a.col - b.col : a.row - b.row
}

/*
 * `tileRefs` of a group has no slots of its own. It is parallel to another array, and there are two policies to find it.
 * They agree as long as `tileRefSlots` is the beginning of `tiles`, which is all that the backend writes today.
 * `slotReaders.test.ts` shows where they differ. Do not switch a reader from one to the other by accident.
 */

/** The slots that `tileRefs` is parallel to. `tileRefSlots` exists after the backend appended a slot without a reference. */
export function refSlotsOf(group: TileGroup): SlotKey[] {
  return group.tileRefSlots ?? group.tiles ?? []
}

/** Policy of the layout, the tileset dialog and the settings of object types. */
export function refByRefSlots(group: TileGroup, slot: SlotKey): TileRef | undefined {
  return group.tileRefs?.[refSlotsOf(group).indexOf(slot)]
}

/** Policy of the inspector and of the collision of tiles. It ignores `tileRefSlots`. */
export function refByTilePosition(group: TileGroup, slot: SlotKey): TileRef | undefined {
  return group.tileRefs?.[(group.tiles ?? []).indexOf(slot)]
}

/** The saved settings of a tile in its group (`metadata.tileOverrides`), stored by the ID of its reference. */
export function savedTileSettings<T extends object>(group: TileGroup, tileId: number | undefined): T | undefined {
  if (tileId == null) return undefined
  return (group.metadata?.tileOverrides as Record<string, T> | null | undefined)?.[String(tileId)]
}
