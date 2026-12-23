import AdjustIcon from '@mui/icons-material/Adjust'
import { Box, Tooltip } from '@mui/material'
import { useRef } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { EditorToolbar, EditorToolbarButton } from '../../../components/EditorToolbar'
import { TilePreviewImage } from './TilePreviewImage'

const TILE_GRID_COLUMNS = 12
const TILE_GRID_CELL = 48
const TILE_GRID_GAP = 10
const TILE_GRID_WIDTH = TILE_GRID_COLUMNS * TILE_GRID_CELL + (TILE_GRID_COLUMNS - 1) * TILE_GRID_GAP

export function TileGridPanel({
  tiles,
  selectedTileIds,
  tileWidth,
  tileHeight,
  isPickingAnimationFrame,
  onToggleTile,
  onPickAnimationFrameTile,
  onAssignSelected,
  assignDisabled,
}: {
  tiles: ExtractedTile[]
  selectedTileIds: number[]
  tileWidth: number
  tileHeight: number
  isPickingAnimationFrame: boolean
  onToggleTile: (tileId: number) => void
  onPickAnimationFrameTile: (tileId: number) => void
  onAssignSelected: () => void
  assignDisabled: boolean
}) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1, width: `${TILE_GRID_WIDTH}px`, maxWidth: '100%' }}>
      <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
        <EditorToolbar>
          <Tooltip title="Assign selected">
            <Box sx={{ display: 'inline-flex' }}>
              <EditorToolbarButton icon={<AdjustIcon />} label="Assign selected" disabled={assignDisabled || selectedTileIds.length === 0} onClick={onAssignSelected} />
            </Box>
          </Tooltip>
        </EditorToolbar>
      </Box>
      <Box sx={{ width: 'fit-content', maxWidth: '100%', overflowX: 'auto', overflowY: 'hidden', pb: 0.5 }}>
        <TileGrid
          tiles={tiles}
          selectedTileIds={selectedTileIds}
          tileWidth={tileWidth}
          tileHeight={tileHeight}
          isPickingAnimationFrame={isPickingAnimationFrame}
          onToggleTile={onToggleTile}
          onPickAnimationFrameTile={onPickAnimationFrameTile}
        />
      </Box>
    </Box>
  )
}

function TileGrid({
  tiles,
  selectedTileIds,
  tileWidth,
  tileHeight,
  isPickingAnimationFrame,
  onToggleTile,
  onPickAnimationFrameTile,
}: {
  tiles: ExtractedTile[]
  selectedTileIds: number[]
  tileWidth: number
  tileHeight: number
  isPickingAnimationFrame: boolean
  onToggleTile: (tileId: number) => void
  onPickAnimationFrameTile: (tileId: number) => void
}) {
  const tileRefs = useRef(new Map<number, HTMLDivElement>())

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: `repeat(${TILE_GRID_COLUMNS}, ${TILE_GRID_CELL}px)`,
        gap: `${TILE_GRID_GAP}px`,
        width: `${TILE_GRID_WIDTH}px`,
        maxWidth: '100%',
        maxHeight: 220,
        overflowY: 'auto',
      }}
    >
      {tiles.map((tile) => {
        const selected = selectedTileIds.includes(tile.id)
        return (
          <Box
            key={tile.id}
            ref={(element: HTMLDivElement | null) => {
              if (element) tileRefs.current.set(tile.id, element)
              else tileRefs.current.delete(tile.id)
            }}
            onClick={(event) => {
              event.preventDefault()
              if (isPickingAnimationFrame) {
                onPickAnimationFrameTile(tile.id)
                return
              }
              onToggleTile(tile.id)
            }}
            sx={{
              width: 48,
              height: 48,
              borderRadius: '4px',
              border: isPickingAnimationFrame ? '1px solid rgba(55,138,221,0.44)' : selected ? '1px solid rgba(93,158,255,0.4)' : '1px solid rgba(255,255,255,0.06)',
              background: isPickingAnimationFrame ? 'rgba(55,138,221,0.10)' : selected ? 'rgba(93,158,255,0.12)' : 'rgba(255,255,255,0.025)',
              display: 'grid',
              placeItems: 'center',
              cursor: isPickingAnimationFrame ? 'copy' : 'pointer',
            }}
          >
            <TilePreviewImage tile={tile} tileWidth={tileWidth} tileHeight={tileHeight} size={36} />
          </Box>
        )
      })}
    </Box>
  )
}
