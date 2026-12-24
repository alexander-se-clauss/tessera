import { Box, Typography } from '@mui/material'
import type { MouseEvent } from 'react'
import type { ExtractedTile } from '../../../model/types'
import type { GroupDraft, TileOverride } from '../types'
import { EmptySurface } from './EmptySurface'
import { LayoutGrid } from './LayoutGrid'

export function TileLayoutPreview({
  activeGroup,
  groups,
  tiles,
  selectedTileId,
  draggedItem,
  tileOverrides,
  sourceImageUrl,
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
  draggedItem: { tileId: number | null; x: number; y: number } | null
  tileOverrides: Record<string, TileOverride>
  sourceImageUrl?: string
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
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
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
            tileRefs={activeGroup.tileRefs}
            tiles={tiles}
            width={Math.max(1, Number(activeGroup.metadata.width ?? 1))}
            height={Math.max(1, Number(activeGroup.metadata.height ?? 1))}
            draggedItem={draggedItem}
            selectedTileId={selectedTileId}
            tileOverrides={tileOverrides}
            sourceImageUrl={sourceImageUrl}
            tileWidth={tileWidth}
            tileHeight={tileHeight}
            highlightedTileId={highlightedTileId}
            fadingTileId={fadingTileId}
            onDragStart={onSetDraggedLayoutItem}
            onDropItem={onMoveLayoutItem}
            onRemove={onRemoveTile}
            onSelectTile={onSetSelectedTileId}
            onOpenContextMenu={(tileId, event, mobile = false) => onOpenContextMenu(tileId, event, mobile, activeGroup.id)}
          />
        </Box>
      ) : (
        <EmptySurface message={groups.length > 0 ? 'Choose a group to arrange its tiles.' : 'Create a group first. Tiles are always assigned to a group.'} />
      )}
    </Box>
  )
}
