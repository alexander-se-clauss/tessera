import type { Dispatch, SetStateAction } from 'react'
import { useAssignTileToTilesetGroupMutation } from '../../api/editorApi'
import type { ExtractedTile } from '../../model/types'
import { pixelSettings } from './animationFrames'
import { assignTilesToGroup, removeFailedTiles } from './groupEdits'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'
import { isUploaded, regionToUpload, withSlot, withTilesetImage } from './uploadedTile'
import type { TilesetDraft } from './useTilesetDraft'

type AssignRegionsOptions = {
  projectId: number
  draft: TilesetDraft
  activeGroup: GroupDraft | null
  setError: Dispatch<SetStateAction<string | null>>
}

/** Adds regions of the source image to the active group and uploads them one after the other. */
export function useAssignRegions({ projectId, draft, activeGroup, setError }: AssignRegionsOptions) {
  const [assignTileToGroup] = useAssignTileToTilesetGroupMutation()

  return (selectedTiles: ExtractedTile[]) => {
    const session = draft.session.current
    const regions = selectedTiles.filter((tile) => !isUploaded(tile))
    if (!session || !activeGroup || !regions.length) return
    const { tileset } = session
    const groupId = activeGroup.id
    const overrides = tileOverridesOf(activeGroup)

    const assign = async (tile: ExtractedTile) => {
      const region = regionToUpload(tile)
      if (!region) throw new Error('The tile has no source image.')
      const override = overrides[String(tile.id)]
      const updated = await assignTileToGroup({
        projectId,
        tilesetId: tileset.id,
        groupId,
        tile: {
          clientId: String(tile.id),
          ...region,
          ...pixelSettings(override),
          animated: false,
          frames: null,
        },
      }).unwrap()
      // The server adds the new slot to the end of the group.
      const slot = updated.groups.find((group) => String(group.id) === groupId)?.tiles?.at(-1)
      if (!slot) throw new Error('No slot was allocated for the tile.')
      draft.updateTiles(session, (tiles) => withTilesetImage(tiles, updated.imageUrl).map((candidate) => (candidate.id === tile.id ? withSlot(candidate, slot, updated) : candidate)))
    }

    setError(null)
    const tileIds = regions.map((tile) => tile.id)
    draft.saveNewGroup(session, groupId)
    draft.addUnsavedAssignment(session)
    draft.setGroups((current) => assignTilesToGroup(current, groupId, tileIds))
    void draft.enqueue(async () => {
      const failedIds: number[] = []
      for (const tile of regions) {
        try {
          await assign(tile)
        } catch {
          failedIds.push(tile.id)
        }
      }
      if (failedIds.length === regions.length) draft.cancelUnsavedAssignment(session)
      if (!failedIds.length || session !== draft.session.current) return
      const [assigned] = assignTilesToGroup([activeGroup], groupId, tileIds)
      draft.setGroups((current) => removeFailedTiles(current, failedIds, activeGroup, assigned))
      setError(regions.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failedIds.length} of ${regions.length} tiles.`)
    })
  }
}
