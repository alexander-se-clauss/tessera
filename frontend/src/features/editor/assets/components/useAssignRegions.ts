import type { Dispatch, SetStateAction } from 'react'
import type { ExtractedTile } from '../../model/types'
import { assignTilesToGroup, removeFailedTiles } from './groupEdits'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'
import { isUploaded } from './uploadedTile'
import type { TilesetDraft } from './useTilesetDraft'

type AssignRegionsOptions = {
  draft: TilesetDraft
  activeGroup: GroupDraft | null
  setError: Dispatch<SetStateAction<string | null>>
}

/** Adds regions of the source image to the active group and uploads them. */
export function useAssignRegions({ draft, activeGroup, setError }: AssignRegionsOptions) {
  return (selectedTiles: ExtractedTile[]) => {
    const regions = selectedTiles.filter((tile) => !isUploaded(tile))
    if (!activeGroup || !regions.length) return
    const groupId = activeGroup.id
    const overrides = tileOverridesOf(activeGroup)
    const tileIds = regions.map((tile) => tile.id)

    setError(null)
    draft.setGroups((current) => assignTilesToGroup(current, groupId, tileIds))
    draft.persistence.assignTiles({
      groupId,
      tiles: regions,
      settingsOf: (tileId) => overrides[String(tileId)],
      onFailed: (failedIds) => {
        const [assigned] = assignTilesToGroup([activeGroup], groupId, tileIds)
        draft.setGroups((current) => removeFailedTiles(current, failedIds, activeGroup, assigned))
        setError(regions.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failedIds.length} of ${regions.length} tiles.`)
      },
    })
  }
}
