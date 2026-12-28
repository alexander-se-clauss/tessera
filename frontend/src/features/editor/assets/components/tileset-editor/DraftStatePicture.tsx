import type { ExtractedTile } from '../../../model/types'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { GroupDraft, ObjectStateDraftDef } from '../types'
import { tileOfState } from '../uploadedTile'
import { TilePreviewImage } from './TilePreviewImage'

type DraftStatePictureProps = {
  state: ObjectStateDraftDef
  group: GroupDraft
  tiles: ExtractedTile[]
  tileWidth: number
  tileHeight: number
}

/** What an object looks like in a state, with the unsaved changes. Nothing if it is absent or has no tile yet. */
export function DraftStatePicture({ state, group, tiles, tileWidth, tileHeight }: DraftStatePictureProps) {
  const tile = state.absent ? null : tileOfState(state, tiles)
  if (!tile) return null
  const settings = tileOverridesOf(group)[String(tile.id)]
  return (
    <TilePreviewImage
      tile={tile} tileWidth={tileWidth} tileHeight={tileHeight} size={20} sourceOffsetX={Number(state.sprite.x ?? 0)} sourceOffsetY={Number(state.sprite.y ?? 0)}
      blockedColors={settings?.blockedColors} deletedPixels={settings?.deletedPixels}
    />
  )
}
