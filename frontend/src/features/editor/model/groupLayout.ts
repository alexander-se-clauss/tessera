import type { TileGroup, TileRef } from './types'

type GridItem<K> = { key: K; x?: number; y?: number; unplaced?: boolean }
export type PlacedItem<K> = { key: K; x: number; y: number }
export type GridLayout<K> = { width: number; height: number; items: PlacedItem<K>[]; unplaced: PlacedItem<K>[] }

/**
 * Gives each item a cell of its own: the saved one if it is free, else the next free cell. Adds rows when the grid is full.
 * Unplaced items are only listed.
 */
export function placeInGrid<K>(group: Pick<TileGroup, 'metadata'>, items: GridItem<K>[]): GridLayout<K> {
  const { metadata } = group
  const placed = new Map<K, PlacedItem<K>>()
  const occupied = new Set<string>()
  const place = (key: K, x: number, y: number) => {
    placed.set(key, { key, x, y })
    occupied.add(`${x},${y}`)
  }

  const all = items.filter((item, index) => items.findIndex((other) => other.key === item.key) === index)
  const isUnplaced = (item: GridItem<K>): item is PlacedItem<K> => Boolean(item.unplaced) && item.x != null && item.y != null
  const unique = all.filter((item) => !isUnplaced(item))
  for (const { key, x, y } of unique) {
    if (x != null && y != null && x >= 0 && y >= 0 && !occupied.has(`${x},${y}`)) place(key, x, y)
  }

  const savedCells = [...placed.values()]
  const width = Math.max(1, Number(metadata?.width ?? metadata?.cols ?? metadata?.columns ?? 1), ...savedCells.map(({ x }) => x + 1))
  let next = 0
  for (const { key } of unique) {
    if (placed.has(key)) continue
    while (occupied.has(`${next % width},${Math.floor(next / width)}`)) next += 1
    place(key, next % width, Math.floor(next / width))
  }

  const cells = unique.map(({ key }) => placed.get(key)!)
  return {
    width,
    height: Math.max(1, Number(metadata?.height ?? metadata?.rows ?? 1), ...cells.map(({ y }) => y + 1)),
    items: cells,
    unplaced: all.filter(isUnplaced).map(({ key, x, y }) => ({ key, x, y })),
  }
}

/** The cells of the given slots of a group. Positions are saved in `tileRefs`, parallel to `tileRefSlots` or else to `tiles`. */
export function layoutSlots(group: TileGroup, slots: string[] = group.tiles ?? []): GridLayout<string> {
  const refSlots = group.tileRefSlots ?? group.tiles ?? []
  return placeInGrid(group, slots.map((slot) => {
    const ref = group.tileRefs?.[refSlots.indexOf(slot)]
    return { key: slot, x: ref?.x, y: ref?.y, unplaced: ref?.unplaced }
  }))
}

/** The references of a group that are in its grid. */
export function placedRefs(refs: TileRef[]): TileRef[] {
  return refs.filter((ref) => !ref.unplaced)
}

/** The items of all cells in row order. Empty cells are null. */
export function gridCells<K>({ width, height, items }: GridLayout<K>): Array<K | null> {
  const cells = Array<K | null>(width * height).fill(null)
  for (const { key, x, y } of items) cells[y * width + x] = key
  return cells
}
