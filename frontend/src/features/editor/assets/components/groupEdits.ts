import { placedRefs } from '../../model/groupLayout'
import { slotForTileIndex } from '../../model/tileSlots'
import type { ExtractedTile, TileRef, TileType, Tileset } from '../../model/types'
import { cleanAnimationRefs, tileOverridesOf } from './tileOverrideEdits'
import { applyBlockToLayout, applyTilesToLayout, moveLayoutItem, stripImportOffsets } from './tilesetImportUtils'
import type { GroupDraft, TileOverride } from './types'
import { isUploaded } from './uploadedTile'

export type LayoutItem = { tileId: number | null; x: number; y: number }

export type TilesetKind = 'background' | 'object'

export function tilesetKind(tileset: Tileset): TilesetKind {
  return (tileset.type ?? tileset.metadata?.type) === 'object' ? 'object' : 'background'
}

export function createGroupDraft(id: string, name: string, tileType: TileType | 'object', width: number, height: number): GroupDraft {
  const solid = tileType === 'wall' || tileType === 'object'
  return {
    id,
    name,
    type: 'environment',
    tileRefs: [],
    metadata: {
      width: Math.max(1, width),
      height: Math.max(1, height),
      tileType,
      solid,
      defaultCollision: solid ? 'solid' : 'none',
      collisionBehavior: 'group',
    },
  }
}

/** Fills the first free cell in row order, adding a row only when full. */
export function appendTileToGroup(group: GroupDraft, tileId: number, sourceOverride?: TileOverride): GroupDraft {
  if (group.tileRefs.some((ref) => ref.tileId === tileId)) return group
  const width = Math.max(1, Number(group.metadata.width ?? 1))
  const occupied = new Set(placedRefs(group.tileRefs).map(({ x, y }) => y * width + x))
  let nextIndex = 0
  while (occupied.has(nextIndex)) nextIndex++
  const nextHeight = Math.max(Number(group.metadata.height ?? 1), Math.floor(nextIndex / width) + 1)
  const overrides = { ...tileOverridesOf(group) }
  if (sourceOverride) {
    overrides[String(tileId)] = structuredClone(sourceOverride)
  }
  return {
    ...group,
    tileRefs: [...group.tileRefs, { tileId, x: nextIndex % width, y: Math.floor(nextIndex / width) }],
    metadata: { ...group.metadata, height: nextHeight, tileOverrides: overrides },
  }
}

/** Removes a tile with its settings. Its cell stays empty, so the other tiles keep their places. */
export function removeTileFromGroupDraft(group: GroupDraft, tileId: number): GroupDraft {
  return {
    ...group,
    tileRefs: group.tileRefs.filter((ref) => ref.tileId !== tileId),
    metadata: { ...group.metadata, tileOverrides: cleanAnimationRefs(tileOverridesOf(group), tileId) },
  }
}

/** Puts a tile back that could not be moved, to its old cell if that is still free. */
export function restoreTile(groups: GroupDraft[], before: GroupDraft, tileId: number): GroupDraft[] {
  const ref = before.tileRefs.find((candidate) => candidate.tileId === tileId)
  if (!ref) return groups
  return groups.map((group) => {
    if (group.id !== before.id || group.tileRefs.some((candidate) => candidate.tileId === tileId)) return group
    const isFree = ref.unplaced || ref.x < Number(group.metadata.width ?? 1) && ref.y < Number(group.metadata.height ?? 1) &&
      !placedRefs(group.tileRefs).some(({ x, y }) => x === ref.x && y === ref.y)
    const override = tileOverridesOf(before)[String(tileId)]
    if (!isFree) return appendTileToGroup(group, tileId, override)
    const tileOverrides = { ...tileOverridesOf(group), ...(override && { [String(tileId)]: override }) }
    return { ...group, tileRefs: [...group.tileRefs, ref], metadata: { ...group.metadata, tileOverrides } }
  })
}

/** With `columns`, the tiles form a block of this width, row by row, and keep their arrangement. Otherwise they fill the free cells. */
export function assignTilesToGroup(groups: GroupDraft[], groupId: string, tileIds: number[], columns?: number): GroupDraft[] {
  return groups.map((group) => (group.id === groupId ? (columns ? applyBlockToLayout(group, tileIds, columns) : applyTilesToLayout(group, tileIds)) : group))
}

/** Removes tiles that could not be assigned, and the rows and columns that were added for them. Other changes stay. */
export function removeFailedTiles(groups: GroupDraft[], failedIds: number[], before: GroupDraft, assigned: GroupDraft): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== before.id) return group
    const tileRefs = group.tileRefs.filter((ref) => !failedIds.includes(ref.tileId))
    const placed = placedRefs(tileRefs)
    const size = (key: 'width' | 'height', used: number) => {
      const current = Number(group.metadata[key] ?? 1)
      if (current !== Number(assigned.metadata[key] ?? 1)) return current
      return Math.min(current, Math.max(Number(before.metadata[key] ?? 1), used))
    }
    return {
      ...group,
      tileRefs,
      metadata: {
        ...group.metadata,
        width: size('width', Math.max(0, ...placed.map((ref) => ref.x + 1))),
        height: size('height', Math.max(0, ...placed.map((ref) => ref.y + 1))),
      },
    }
  })
}

export function removeTile(groups: GroupDraft[], groupId: string, tileId: number): GroupDraft[] {
  return groups.map((group) => (group.id === groupId ? removeTileFromGroupDraft(group, tileId) : group))
}

export function moveTileToGroup(groups: GroupDraft[], tileId: number, sourceGroupId: string, targetGroupId: string): GroupDraft[] {
  const sourceOverride = findTileOverride(groups, sourceGroupId, tileId)
  return groups.map((group) => {
    if (group.id === sourceGroupId) return removeTileFromGroupDraft(group, tileId)
    if (group.id === targetGroupId) return appendTileToGroup(group, tileId, sourceOverride)
    return group
  })
}

export function duplicateTileToGroup(groups: GroupDraft[], tileId: number, sourceGroupId: string, targetGroupId: string): GroupDraft[] {
  const sourceOverride = findTileOverride(groups, sourceGroupId, tileId)
  return groups.map((group) => (group.id === targetGroupId ? appendTileToGroup(group, tileId, sourceOverride) : group))
}

export function moveItemInGroup(groups: GroupDraft[], groupId: string, source: LayoutItem, target: LayoutItem): GroupDraft[] {
  return groups.map((group) => (group.id !== groupId ? group : moveLayoutItem(group, source, target)))
}

/**
 * Changes the size of a group without rearranging its tiles. Tiles outside of the new size become unplaced.
 * They remember their cell and return to it as soon as it exists again and is free.
 */
export function updateGroupDimension(groups: GroupDraft[], groupId: string, key: 'width' | 'height', value: number): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const metadata = { ...group.metadata, [key]: Math.max(1, value) }
    const isInside = ({ x, y }: TileRef) => x < Number(metadata.width ?? 1) && y < Number(metadata.height ?? 1)
    const occupied = new Set(placedRefs(group.tileRefs).filter(isInside).map(({ x, y }) => `${x},${y}`))
    const tileRefs = group.tileRefs.map((ref) => {
      if (!ref.unplaced) return isInside(ref) ? ref : { ...ref, unplaced: true }
      const cell = `${ref.x},${ref.y}`
      if (!isInside(ref) || occupied.has(cell)) return ref
      occupied.add(cell)
      return { tileId: ref.tileId, x: ref.x, y: ref.y }
    })
    return { ...group, tileRefs, metadata }
  })
}

export function renameGroup(groups: GroupDraft[], groupId: string, name: string): GroupDraft[] {
  return groups.map((group) => (group.id === groupId ? { ...group, name } : group))
}

/** Whether the tiles of a group are solid if they have no setting of their own. */
export function updateGroupSolid(groups: GroupDraft[], groupId: string, solid: boolean): GroupDraft[] {
  return groups.map((group) => (
    group.id === groupId ? { ...group, metadata: { ...group.metadata, solid, defaultCollision: solid ? 'solid' : 'none' } } : group
  ))
}

/** All groups of an object tileset have the type "Object". */
export function withObjectType(group: GroupDraft): GroupDraft {
  const solid = group.metadata.solid ?? true
  return {
    ...group,
    metadata: { ...group.metadata, tileType: 'object', solid, defaultCollision: group.metadata.defaultCollision ?? (solid ? 'solid' : 'none') },
  }
}

export function updateGroupTileType(groups: GroupDraft[], groupId: string, tileType: TileType): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const solid = tileType === 'wall' || tileType === 'object'
    return { ...group, metadata: { ...group.metadata, tileType, solid, defaultCollision: solid ? 'solid' : 'none' } }
  })
}

/** The groups in the form in which the API saves them. Tiles without a slot on the tileset are left out. */
export function groupDraftsToServerGroups(drafts: GroupDraft[], tileset: Tileset, tiles: ExtractedTile[]) {
  const tileById = new Map(tiles.map((tile) => [tile.id, tile]))
  return drafts.map((group, orderIndex) => {
    const isObjectTileset = tilesetKind(tileset) === 'object'
    const placed = group.tileRefs.flatMap((ref) => {
      const tile = tileById.get(ref.tileId)
      return tile && isUploaded(tile) ? [{ ref, tile }] : []
    })
    // Settings of animation frames and state sprites are stored with their slots.
    const ownIds = new Set(placed.map(({ ref }) => String(ref.tileId)))
    const ownOverrides = Object.fromEntries(Object.entries(tileOverridesOf(group)).filter(([tileId]) => ownIds.has(tileId)))
    const tileOverrides = withUploadedFrameRefs(stripImportOffsets(ownOverrides), tileById)
    const tileType = isObjectTileset ? 'object' : String(group.metadata.tileType ?? 'floor')
    return {
      id: group.id,
      name: group.name,
      type: tileType,
      orderIndex,
      solid: Boolean(group.metadata.solid ?? (tileType === 'wall' || tileType === 'object')),
      metadata: {
        ...group.metadata,
        tileType,
        tileOverrides,
      },
      tileRefs: placed.map(({ ref }) => ref),
      tiles: placed.map(({ tile }) => slotForTileIndex(tile.index, tileset)),
    }
  })
}

function findTileOverride(groups: GroupDraft[], groupId: string, tileId: number): TileOverride | undefined {
  const group = groups.find((candidate) => candidate.id === groupId)
  return group ? tileOverridesOf(group)[String(tileId)] : undefined
}

/** Frames refer to their tile by ID while editing, so their slot is only known here. */
function withUploadedFrameRefs(overrides: Record<string, TileOverride>, tileById: Map<number, ExtractedTile>): Record<string, TileOverride> {
  const isPending = (tileId: number) => {
    const tile = tileById.get(tileId)
    return tile !== undefined && !isUploaded(tile)
  }
  return Object.fromEntries(Object.entries(overrides).map(([key, override]) => [key, {
    ...override,
    ...(override.animationFrames && {
      animationFrames: override.animationFrames
        .filter((frame) => !isPending(frame.tileId))
        .map((frame) => ({ ...frame, tileIndex: tileById.get(frame.tileId)?.index ?? frame.tileIndex })),
    }),
    ...(override.animationFrameTileIds && { animationFrameTileIds: override.animationFrameTileIds.filter((tileId) => !isPending(tileId)) }),
  }]))
}

/** The tile that is shown for a group: the upper left one of the layout, or any other if none is placed. */
export function firstTileId({ tileRefs }: GroupDraft): number | null {
  const [first] = placedRefs(tileRefs).toSorted((a, b) => a.y - b.y || a.x - b.x)
  return (first ?? tileRefs[0])?.tileId ?? null
}

/** Columns and rows of regions that were selected with one click, e.g. 3x2. Added in their order, they keep their arrangement. */
export function regionsSize(tiles: ExtractedTile[]): { width: number; height: number } {
  const count = (values: Array<number | undefined>) => Math.max(1, new Set(values).size)
  return { width: count(tiles.map(({ source }) => source?.x)), height: count(tiles.map(({ source }) => source?.y)) }
}
