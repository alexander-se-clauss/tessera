import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { useAssignTileToTilesetGroupMutation } from '../../api/editorApi'
import type { ExtractedTile, Tileset } from '../../model/types'
import { pixelSettings } from './animationFrames'
import { tileOverridesOf } from './tileOverrideEdits'
import type { GroupDraft } from './types'
import { isUploaded, withSlot } from './uploadedTile'

type AssignRegionsOptions = {
  open: boolean
  projectId: number
  tileset: Tileset | null
  activeGroup: GroupDraft | null
  selectedTiles: ExtractedTile[]
  gridW: number
  gridH: number
  trackUpload: (upload: () => Promise<void>) => Promise<void>
  setSyntheticTiles: Dispatch<SetStateAction<ExtractedTile[]>>
  setError: Dispatch<SetStateAction<string | null>>
  /** Shows the tiles in the group before they are uploaded. */
  onAssign: () => void
  /** The last state of the tileset contains all successful uploads. */
  onFailed: (tileIds: number[], tileset: Tileset, groupId: string) => void
}

/** Uploads the selected regions of the source image one after the other and adds them to the active group. */
export function useAssignRegions({
  open,
  projectId,
  tileset,
  activeGroup,
  selectedTiles,
  gridW,
  gridH,
  trackUpload,
  setSyntheticTiles,
  setError,
  onAssign,
  onFailed,
}: AssignRegionsOptions) {
  const [assignTileToGroup] = useAssignTileToTilesetGroupMutation()

  const destinationVersion = useRef(0)
  const tilesetId = tileset?.id
  useEffect(() => {
    destinationVersion.current++
  }, [open, tilesetId])

  return () => {
    const regions = selectedTiles.filter((tile) => !isUploaded(tile))
    if (!tileset || !activeGroup || !regions.length) return
    const groupId = activeGroup.id
    const overrides = tileOverridesOf(activeGroup)
    const version = destinationVersion.current
    setError(null)
    onAssign()
    void trackUpload(async () => {
      const failedIds: number[] = []
      let latest = tileset
      for (const tile of regions) {
        const override = overrides[String(tile.id)]
        try {
          if (!tile.source) throw new Error('The tile has no source image.')
          latest = await assignTileToGroup({
            projectId,
            tilesetId: tileset.id,
            groupId,
            sourceImage: tile.source.file,
            tile: {
              clientId: String(tile.id),
              sourceX: tile.source.x + Number(override?.sourceOffsetX ?? 0),
              sourceY: tile.source.y + Number(override?.sourceOffsetY ?? 0),
              width: gridW,
              height: gridH,
              ...pixelSettings(override),
              animated: false,
              frames: null,
            },
          }).unwrap()
          if (version !== destinationVersion.current) return
          // The server adds the new slot to the end of the group.
          const slot = latest.groups.find((group) => String(group.id) === groupId)?.tiles?.at(-1)
          if (!slot) throw new Error('No slot was allocated for the tile.')
          const updated = latest
          setSyntheticTiles((current) => current.map((candidate) => (candidate.id === tile.id ? withSlot(candidate, slot, updated) : candidate)))
        } catch {
          if (version !== destinationVersion.current) return
          failedIds.push(tile.id)
        }
      }
      if (!failedIds.length) return
      onFailed(failedIds, latest, groupId)
      setError(regions.length === 1 ? 'Failed to assign the tile.' : `Failed to assign ${failedIds.length} of ${regions.length} tiles.`)
    })
  }
}
