import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { ExtractedTile, Tileset } from '../../model/types'
import type { SourceRegion } from './sourceRegionTiles'
import { EmptySourceCanvas } from './tileset-editor/EmptySourceCanvas'
import { GroupForm } from './tileset-editor/GroupForm'
import { LayoutPanel } from './tileset-editor/LayoutPanel'
import { SourceRegionPanel } from './tileset-editor/SourceRegionPanel'
import { TileInspector } from './tileset-editor/TileInspector'
import type { TileActions } from './useTileActions'
import { useTilePicker } from './useTilePicker'
import type { TilesetWorkspace } from './useTilesetWorkspace'

const TILE_SIZE = 16

type TilesetOrganizeCollisionStepProps = {
  workspace: TilesetWorkspace
  actions: TileActions
  tilesets: Tileset[]
  approvedTiles: ExtractedTile[]
  sourceImageUrl?: string
  sourceImageWidth?: number
  sourceImageHeight?: number
  sourceGridW?: number
  sourceGridH?: number
  hasTargetTileset?: boolean
  sourceToolbarContent?: ReactNode
  targetSelector?: ReactNode
  organizeSelectedTileIds: number[]
  onToggleSourceRegion?: (regions: SourceRegion[]) => void
  onCreateSourceRegionTile?: (region: SourceRegion) => ExtractedTile | null
  onAssignSelectedToGroup: () => void
}

export function TilesetOrganizeCollisionStep({
  workspace,
  actions,
  tilesets,
  approvedTiles,
  sourceImageUrl,
  sourceImageWidth = 0,
  sourceImageHeight = 0,
  sourceGridW = TILE_SIZE,
  sourceGridH = TILE_SIZE,
  hasTargetTileset = true,
  sourceToolbarContent,
  targetSelector,
  organizeSelectedTileIds,
  onToggleSourceRegion,
  onCreateSourceRegionTile,
  onAssignSelectedToGroup,
}: TilesetOrganizeCollisionStepProps) {
  const picker = useTilePicker({ workspace, actions, sourceImageUrl })

  const pickSourceRegion = (region: SourceRegion) => {
    if (!picker.target) return
    if (picker.kind === 'state') {
      actions.setStateSpriteFromImage(picker.target, region)
    } else {
      const tile = onCreateSourceRegionTile?.(region)
      if (!tile) return
      actions.addFrame(picker.target, tile)
    }
    picker.finish()
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          lg: 'minmax(0, 1fr) minmax(0, 350px)',
        },
        gap: 0,
        flex: 1,
        minHeight: 0,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
          overflowY: 'hidden',
          overflowX: 'hidden',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          p: 2,
        }}
      >
        {sourceImageUrl && onToggleSourceRegion ? (
          <SourceRegionPanel
            toolbarContent={sourceToolbarContent}
            imageUrl={sourceImageUrl}
            imageWidth={sourceImageWidth}
            imageHeight={sourceImageHeight}
            gridW={sourceGridW}
            gridH={sourceGridH}
            tiles={approvedTiles}
            selectedTileIds={organizeSelectedTileIds}
            picking={picker.kind}
            onCancelPicking={picker.finish}
            onToggleSourceRegion={onToggleSourceRegion}
            onPickRegion={pickSourceRegion}
            onAssignSelected={onAssignSelectedToGroup}
            assignDisabled={!workspace.activeGroup || organizeSelectedTileIds.length === 0}
          />
        ) : (
          <EmptySourceCanvas toolbarContent={sourceToolbarContent} />
        )}

      </Box>

      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: 'auto',
          maxWidth: '100%',
          height: '100%',
          maxHeight: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 3,
          overflowY: 'auto',
          overflowX: 'hidden',
          p: 2,
          '& > *': {
            minWidth: 0,
            maxWidth: '100%',
            width: '100%',
            flexShrink: 0,
          },
        }}
      >
        {!hasTargetTileset ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Select a tileset to edit.
          </Typography>
        ) : (
          <>
            {targetSelector}
            <GroupForm workspace={workspace} />
            <LayoutPanel workspace={workspace} actions={actions} picker={picker} tilesets={tilesets} hasCancelButton={!sourceImageUrl} />
            <TileInspector workspace={workspace} actions={actions} picker={picker} />
          </>
        )}
      </Box>
    </Box>
  )
}
