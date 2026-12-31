import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material'
import type { Tileset, TileType } from '../../../model/types'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { TileActions } from '../useTileActions'
import type { TilePicker } from '../useTilePicker'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { RegionFields, UnknownSourceHint } from './RegionFields'
import { TileCollisionEditor, type TileTab } from './TileCollisionEditor'

/** All settings of the selected tile, with the way back to its group. Shows nothing without a tile, but keeps the chosen tab. */
export function TileInspector({ projectId, workspace, actions, picker, initialTab, contactTags, sprites }: { projectId: number; workspace: TilesetWorkspace; actions: TileActions; picker: TilePicker; initialTab: TileTab; contactTags: string[]; sprites: Tileset[] }) {
  const { sourceImages, tileset, tiles } = workspace
  const { editedGroup: group, editedTileId: tileId } = picker
  if (!tileset) return null
  const override = group && tileId != null ? tileOverridesOf(group)[String(tileId)] ?? {} : {}
  const defaultCollision = String(group?.metadata.defaultCollision ?? ((group?.metadata.solid ?? false) ? 'solid' : 'none'))

  const showGroup = () => {
    picker.finish()
    workspace.setSelectedTileId(null)
  }

  return (
    <>
    {group && tileId != null && (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
        <Tooltip title="Back to the group">
          <ButtonBase onClick={showGroup} sx={groupLinkSx}>
            <Typography noWrap sx={{ fontSize: 13, fontWeight: 500 }}>{group.name}</Typography>
          </ButtonBase>
        </Tooltip>
        <ChevronRightIcon sx={{ fontSize: 16, color: 'rgba(220,230,245,0.42)' }} />
        <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'rgba(240,245,255,0.92)' }}>Tile</Typography>
      </Box>
    )}
    <TileCollisionEditor
      projectId={projectId}
      initialTab={initialTab}
      selectedTile={tiles.find((tile) => tile.id === tileId) ?? null}
      selectedTileId={tileId}
      allTiles={tiles}
      activeGroup={group}
      tileWidth={tileset.tileWidth}
      tileHeight={tileset.tileHeight}
      effectiveType={(override.tileType ?? group?.metadata.tileType ?? 'floor') as TileType}
      effectiveSolid={override.solid ?? defaultCollision === 'solid'}
      isPickingAnimationFrame={picker.kind === 'frame'}
      onToggleAnimationFramePick={picker.toggleFrame}
      renderRegion={(tile, ownerId = tile.id) => (tile.source ? (
        <RegionFields
          key={tile.id}
          tile={tile}
          image={sourceImages.find((image) => image.id === tile.source?.imageId)}
          onMove={(position) => actions.moveRegion(tile.id, ownerId, position)}
        />
      ) : <UnknownSourceHint />)}
      onUpdateTileOverride={actions.updateOverride}
      stateSpritePickerIdx={picker.stateIndex}
      onToggleStateSpritePick={picker.toggleState}
      onCancelPick={picker.finish}
      contactTags={contactTags}
      sprites={sprites}
    />
    </>
  )
}

const groupLinkSx = {
  minWidth: 0,
  ml: -1,
  px: 1,
  py: 0.5,
  borderRadius: '8px',
  color: '#5d9eff',
  '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.055)' },
}
