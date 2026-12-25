import type { ExtractedTile } from '../../model/types'
import type { GroupDraft } from './types'

export type UsedRegion = { tileId: number; x: number; y: number; width: number; height: number; kind: 'selected' | 'active' | 'other' }

type UsedRegionsOptions = {
  groups: GroupDraft[]
  tiles: ExtractedTile[]
  activeGroupId: string | undefined
  selectedTileId: number | null
  /** The image that is shown. */
  imageId: number
}

const DRAWING_ORDER = ['other', 'active', 'selected']

/** Regions of the image that belong to a tile of a group. The most important ones are last, to be drawn on top. */
export function usedRegions({ groups, tiles, activeGroupId, selectedTileId, imageId }: UsedRegionsOptions): UsedRegion[] {
  const tileById = new Map(tiles.map((tile) => [tile.id, tile]))
  return groups.flatMap((group) => group.tileRefs.flatMap(({ tileId }): UsedRegion[] => {
    const source = tileById.get(tileId)?.source
    if (source?.imageId !== imageId) return []
    const { x, y, width, height } = source
    const isActive = group.id === activeGroupId
    return [{ tileId, x, y, width, height, kind: !isActive ? 'other' : tileId === selectedTileId ? 'selected' : 'active' }]
  })).toSorted((a, b) => DRAWING_ORDER.indexOf(a.kind) - DRAWING_ORDER.indexOf(b.kind))
}
