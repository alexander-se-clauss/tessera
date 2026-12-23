import type { ExtractedTile } from '../../model/types'
import { resolveAnimationFrames } from './animationFrames'
import { stripImportOffsets } from './tilesetImportUtils'
import type { AnimationFrameRef, GroupDraft, TileOverride } from './types'

export function tileOverridesOf(group: GroupDraft): Record<string, TileOverride> {
  return (group.metadata.tileOverrides ?? {}) as Record<string, TileOverride>
}

/** Removes the settings of a tile, and the tile from the animations of other tiles. */
export function cleanAnimationRefs(overrides: Record<string, TileOverride>, removedTileId: number) {
  const nextOverrides: Record<string, TileOverride> = {}
  for (const [key, override] of Object.entries(overrides)) {
    if (Number(key) === removedTileId) continue
    nextOverrides[key] = {
      ...override,
      animationFrames: override.animationFrames?.filter((frame, index) => index === 0 || frame.tileId !== removedTileId),
      animationFrameTileIds: override.animationFrameTileIds?.filter((tileId) => tileId !== removedTileId),
    }
  }
  return nextOverrides
}

export function updateTileOverride(groups: GroupDraft[], groupId: string, tileId: number, updates: Partial<TileOverride>): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const overrides = tileOverridesOf(group)
    const existing = overrides[String(tileId)] ?? {}
    return { ...group, metadata: { ...group.metadata, tileOverrides: { ...overrides, [String(tileId)]: { ...existing, ...updates } } } }
  })
}

/** Whether a change of the settings also changes the image of the tile in the tileset. */
export function changesTileImage(updates: Partial<TileOverride>): boolean {
  return (
    'blockedColors' in updates ||
    'deletedPixels' in updates ||
    'sourceOffsetX' in updates ||
    'sourceOffsetY' in updates ||
    'animationFrames' in updates ||
    'animationFrameTileIds' in updates ||
    'animationFrameDuration' in updates
  )
}

export function appendAnimationFrame(
  groups: GroupDraft[],
  groupId: string,
  baseTileId: number,
  frame: AnimationFrameRef,
  tiles: ExtractedTile[],
): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const overrides = tileOverridesOf(group)
    const existing = overrides[String(baseTileId)] ?? {}
    const baseTile = tiles.find((candidate) => candidate.id === baseTileId) ?? null
    const currentFrames = baseTile
      ? resolveAnimationFrames(baseTile, existing, tiles)
      : existing.animationFrames ?? []
    const baseFrame: AnimationFrameRef | null = baseTile
      ? { tileId: baseTile.id, tileIndex: baseTile.index, x: currentFrames[0]?.x ?? 0, y: currentFrames[0]?.y ?? 0 }
      : null
    const frames = [
      ...(currentFrames.length > 0 ? currentFrames : baseFrame ? [baseFrame] : []),
      frame,
    ]
    const mergedOverride: TileOverride = {
      ...existing,
      animationFrames: frames,
      animationFrameTileIds: frames.map((candidate) => candidate.tileId),
      animationFrameDuration: Number(existing.animationFrameDuration ?? 120),
      animationLoop: true,
    }
    return { ...group, metadata: { ...group.metadata, tileOverrides: { ...overrides, [String(baseTileId)]: mergedOverride } } }
  })
}

export function clearTileOverride(groups: GroupDraft[], groupId: string, tileId: number): GroupDraft[] {
  return groups.map((group) => {
    if (group.id !== groupId) return group
    const rest = { ...tileOverridesOf(group) }
    delete rest[String(tileId)]
    return { ...group, metadata: { ...group.metadata, tileOverrides: rest } }
  })
}

/** Removes the offsets of a tile in the source image, because its uploaded image already contains them. */
export function clearImportOffsets(groups: GroupDraft[], tileId: number): GroupDraft[] {
  return groups.map((group) => {
    const overrides = tileOverridesOf(group)
    const existing = overrides[String(tileId)]
    if (!existing) return group
    return {
      ...group,
      metadata: {
        ...group.metadata,
        tileOverrides: {
          ...overrides,
          [String(tileId)]: stripImportOffsets({ [String(tileId)]: existing })[String(tileId)],
        },
      },
    }
  })
}
