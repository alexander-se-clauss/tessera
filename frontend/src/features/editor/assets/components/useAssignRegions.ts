import type { Dispatch, SetStateAction } from 'react'
import { useAssignTileToTilesetGroupMutation } from '../../api/editorApi'
import type { ExtractedTile, Tileset } from '../../model/types'
import { pixelSettings } from './animationFrames'
import { assignTilesToGroup, clearTileCell } from './groupEdits'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'
import { isUploaded, withSlot } from './uploadedTile'
import type { TilesetDraft } from './useTilesetDraft'

type AssignRegionsOptions = {
  projectId: number
  draft: TilesetDraft
  activeGroup: GroupDraft | null
  setError: Dispatch<SetStateAction<string | null>>
  /** Shows the state of the server. It contains all successful uploads. */
  onReload: (tileset: Tileset, groupId: string) => void
}

/** Adds regions of the source image to the active group and uploads them one after the other. */
export function useAssignRegions({ projectId, draft, activeGroup, setError, onReload }: AssignRegionsOptions) {
  const [assignTileToGroup] = useAssignTileToTilesetGroupMutation()

  return (selectedTiles: ExtractedTile[]) => {
    const session = draft.session.current
    const regions = selectedTiles.filter((tile) => !isUploaded(tile))
    if (!session || !activeGroup || !regions.length) return
    const { tileset } = session
    const groupId = activeGroup.id
    const overrides = tileOverridesOf(activeGroup)

    const assign = async (tile: ExtractedTile) => {
      if (!tile.source) throw new Error('The tile has no source image.')
      const override = overrides[String(tile.id)]
      const updated = await assignTileToGroup({
        projectId,
        tilesetId: tileset.id,
        groupId,
        sourceImage: tile.source.file,
        tile: {
          clientId: String(tile.id),
          sourceX: tile.source.x + Number(override?.sourceOffsetX ?? 0),
          sourceY: tile.source.y + Number(override?.sourceOffsetY ?? 0),
          width: tileset.tileWidth,
          height: tileset.tileHeight,
          ...pixelSettings(override),
          animated: false,
          frames: null,
        },
      }).unwrap()
      // The server adds the new slot to the end of the group.
      const slot = updated.groups.find((group) => String(group.id) === groupId)?.tiles?.at(-1)
      if (!slot) throw new Error('No slot was allocated for the tile.')
      draft.updateTiles(session, (tiles) => tiles.map((candidate) => (candidate.id === tile.id ? withSlot(candidate, slot, updated) : candidate)))
      return updated
    }

    setError(null)
    draft.setGroups((current) => assignTilesToGroup(current, groupId, regions.map((tile) => tile.id)))
    void draft.enqueue(async () => {
      const failedIds: number[] = []
      let latest = tileset
      for (const tile of regions) {
        try {
          latest = await assign(tile)
        } catch {
          failedIds.push(tile.id)
        }
      }
      if (!failedIds.length || session !== draft.session.current) return
      if (session.isUnsaved) {
        draft.setGroups((current) => failedIds.reduce((groups, tileId) => clearTileCell(groups, groupId, tileId), current))
      } else {
        onReload(latest, groupId)
      }
      setError(regions.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failedIds.length} of ${regions.length} tiles.`)
    })
  }
}
