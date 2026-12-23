import type { ExtractedTile, TileType, Tileset } from '../../model/types'
import { cleanAnimationRefs, tileOverridesOf } from './tileOverrideEdits'
import { applyTilesToLayout, moveLayoutItem, normalizeLayout, slotForTileIndex, stripImportOffsets } from './tilesetImportUtils'
import type { GroupDraft, TileOverride } from './types'

export type LayoutItem = { tileId: number | null; x: number; y: number }

export function tilesetKind(tileset: Tileset): 'background' | 'object' {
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
  const occupied = new Set(group.tileRefs.map(({ x, y }) => y * width + x))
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

/** Removes a tile with its settings and closes the gaps in the layout. */
export function removeTileFromGroupDraft(group: GroupDraft, tileId: number): GroupDraft {
  const overrides = cleanAnimationRefs(tileOverridesOf(group), tileId)
  const width = Math.max(1, Number(group.metadata.width ?? 1))
  const remainingIds = group.tileRefs.filter((ref) => ref.tileId !== tileId).map((ref) => ref.tileId)
  const nextRefs = remainingIds.map((id, index) => ({ tileId: id, x: index % width, y: Math.floor(index / width) }))
  const nextHeight = Math.max(1, Math.ceil(nextRefs.length / width))
  return {
    ...group,
    tileRefs: nextRefs,
    metadata: { ...group.metadata, height: nextHeight, tileOverrides: overrides },
  }
}

export function assignTilesToGroup(groups: GroupDraft[], groupId: string, tileIds: number[]): GroupDraft[] {
  return groups.map((group) => (group.id === groupId ? applyTilesToLayout(group, tileIds) : group))
}

/** Removes a tile and leaves its cell empty. Its settings stay. */
export function clearTileCell(groups: GroupDraft[], groupId: string, tileId: number): GroupDraft[] {
  return groups.map((group) => (
    group.id !== groupId
      ? group
      : normalizeLayout({ ...group, tileRefs: group.tileRefs.filter((ref) => ref.tileId !== tileId) })
  ))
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

export function updateGroupDimension(groups: GroupDraft[], groupId: string, key: 'width' | 'height', value: number): GroupDraft[] {
  return groups.map((group) => (
    group.id !== groupId ? group : normalizeLayout({ ...group, metadata: { ...group.metadata, [key]: Math.max(1, value) } })
  ))
}

export function updateGroupMeta(groups: GroupDraft[], groupId: string, key: string, value: unknown): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    if (key === 'name') return { ...group, name: String(value) }
    if (key === 'defaultCollision') {
      const defaultCollision = String(value)
      return { ...group, metadata: { ...group.metadata, defaultCollision, solid: defaultCollision === 'solid' } }
    }
    return { ...group, metadata: { ...group.metadata, [key]: value } }
  })
}

export function updateGroupTileType(groups: GroupDraft[], groupId: string, tileType: TileType): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const solid = tileType === 'wall' || tileType === 'object'
    return { ...group, metadata: { ...group.metadata, tileType, solid, defaultCollision: solid ? 'solid' : 'none' } }
  })
}

/** The groups in the form in which the API saves them. */
export function groupDraftsToServerGroups(drafts: GroupDraft[], tileset: Tileset, tiles: ExtractedTile[]) {
  return drafts.map((group, orderIndex) => {
    const isObjectTileset = tilesetKind(tileset) === 'object'
    const tileOverrides = stripImportOffsets(tileOverridesOf(group))
    const tileType = isObjectTileset ? 'object' : String(group.metadata.tileType ?? (group.name === 'Objects' ? 'object' : 'floor'))
    const isSystemObjectsGroup = !isObjectTileset && (tileType === 'object' || group.name === 'Objects' || String(group.metadata.systemRole) === 'objects')
    return {
      id: isSystemObjectsGroup ? 'objects' : group.id,
      name: isSystemObjectsGroup ? 'Objects' : group.name,
      type: tileType,
      system: isSystemObjectsGroup,
      orderIndex,
      solid: Boolean(group.metadata.solid ?? (tileType === 'wall' || tileType === 'object')),
      metadata: {
        ...group.metadata,
        tileType,
        systemRole: isSystemObjectsGroup ? 'objects' : group.metadata.systemRole,
        tileOverrides,
      },
      tileRefs: group.tileRefs,
      tiles: group.tileRefs
        .map((ref) => {
          const tile = tiles.find((candidate) => candidate.id === ref.tileId)
          return tile ? slotForTileIndex(tile.index, tileset) : null
        })
        .filter((slot): slot is string => slot != null),
    }
  })
}

function findTileOverride(groups: GroupDraft[], groupId: string, tileId: number): TileOverride | undefined {
  const group = groups.find((candidate) => candidate.id === groupId)
  return group ? tileOverridesOf(group)[String(tileId)] : undefined
}
