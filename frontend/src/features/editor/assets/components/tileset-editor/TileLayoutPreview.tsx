import { Box, Typography } from '@mui/material'
import type { MouseEvent } from 'react'
import type { ExtractedTile } from '../../../model/types'
import type { GroupDraft, TileOverride } from '../types'
import { EmptySurface } from './EmptySurface'
import { LayoutGrid, UnplacedTiles, type LayoutCellOptions } from './LayoutGrid'

export function TileLayoutPreview({
  activeGroup,
  groups,
  tiles,
  selectedTileId,
  isPicking,
  draggedItem,
  tileOverrides,
  tileWidth,
  tileHeight,
  highlightedTileId,
  fadingTileId,
  flashActive,
  onSetSelectedTileId,
  onSetDraggedLayoutItem,
  onMoveLayoutItem,
  onRemoveTile,
  onOpenContextMenu,
}: {
  activeGroup: GroupDraft | null
  groups: GroupDraft[]
  tiles: ExtractedTile[]
  selectedTileId: number | null
  isPicking: boolean
  draggedItem: { tileId: number | null; x: number; y: number } | null
  tileOverrides: Record<string, TileOverride>
  tileWidth: number
  tileHeight: number
  highlightedTileId: number | null
  fadingTileId: number | null
  flashActive: boolean
  onSetSelectedTileId: (tileId: number | null) => void
  onSetDraggedLayoutItem: (item: { tileId: number | null; x: number; y: number } | null) => void
  onMoveLayoutItem: (source: { tileId: number | null; x: number; y: number }, target: { tileId: number | null; x: number; y: number }) => void
  onRemoveTile: (tileId: number) => void
  onOpenContextMenu: (tileId: number, event: MouseEvent<HTMLElement>, mobile?: boolean, groupId?: string) => void
}) {
  const cellOptions: LayoutCellOptions = {
    draggedItem,
    selectedTileId,
    isPicking,
    tileOverrides,
    tileWidth,
    tileHeight,
    highlightedTileId,
    fadingTileId,
    onDragStart: onSetDraggedLayoutItem,
    onDropItem: onMoveLayoutItem,
    onRemove: onRemoveTile,
    onSelectTile: onSetSelectedTileId,
    onOpenContextMenu: (tileId, event, mobile = false) => onOpenContextMenu(tileId, event, mobile, activeGroup?.id),
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography sx={captionSx}>
          Layout preview
        </Typography>
      </Box>
      {activeGroup ? (
        <Box
          sx={{
            overflowX: 'auto',
            overflowY: 'hidden',
            gap: 1.25,
            pb: 0.25,
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            border: flashActive ? '1px solid rgba(65,214,117,0.45)' : '1px solid transparent',
            boxShadow: flashActive ? '0 0 0 3px rgba(65,214,117,0.12)' : 'none',
            borderRadius: 1,
            transition: 'border-color 300ms ease, box-shadow 300ms ease',
          }}
        >
          <LayoutGrid
            {...cellOptions}
            tileRefs={activeGroup.tileRefs}
            tiles={tiles}
            width={Math.max(1, Number(activeGroup.metadata.width ?? 1))}
            height={Math.max(1, Number(activeGroup.metadata.height ?? 1))}
          />
        </Box>
      ) : (
        <EmptySurface message={groups.length > 0 ? 'Choose a group to arrange its tiles.' : 'Create a group first. Tiles are always assigned to a group.'} />
      )}
      {activeGroup?.tileRefs.some((ref) => ref.unplaced) ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 1.5 }}>
          <Typography sx={captionSx}>Unplaced tiles</Typography>
          <Typography sx={{ fontSize: 12, color: '#8f9baa', lineHeight: 1.45 }}>
            Outside of the group size and hidden in the palettes. Drag them into the layout, or enlarge the group.
          </Typography>
          <UnplacedTiles {...cellOptions} tileRefs={activeGroup.tileRefs} tiles={tiles} />
        </Box>
      ) : null}
    </Box>
  )
}

const captionSx = {
  fontSize: 11,
  fontWeight: 650,
  color: 'rgba(220,230,245,0.42)',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
}
