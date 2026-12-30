import type { Dispatch, SetStateAction } from 'react'
import type { ExtractedTile } from '../../model/types'
import { assignTilesToGroup, regionsSize, removeFailedTiles } from './groupEdits'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'
import { isUploaded } from './uploadedTile'
import type { TilesetDraft } from './useTilesetDraft'

type AssignRegionsOptions = {
  draft: TilesetDraft
  setError: Dispatch<SetStateAction<string | null>>
}

/** Adds regions of the source image to a group and uploads them. */
export function useAssignRegions({ draft, setError }: AssignRegionsOptions) {
  return (group: GroupDraft, selectedTiles: ExtractedTile[]) => {
    const regions = selectedTiles.filter((tile) => !isUploaded(tile))
    if (!regions.length) return
    const groupId = group.id
    const overrides = tileOverridesOf(group)
    const tileIds = regions.map((tile) => tile.id)
    const { width: columns } = regionsSize(regions)

    setError(null)
    draft.setGroups((current) => assignTilesToGroup(current, groupId, tileIds, columns))
    draft.persistence.assignTiles({
      groupId,
      tiles: regions,
      settingsOf: (tileId) => overrides[String(tileId)],
      onFailed: (failedIds) => {
        const [assigned] = assignTilesToGroup([group], groupId, tileIds, columns)
        draft.setGroups((current) => removeFailedTiles(current, failedIds, group, assigned))
        setError(regions.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failedIds.length} of ${regions.length} tiles.`)
      },
    })
  }
}
