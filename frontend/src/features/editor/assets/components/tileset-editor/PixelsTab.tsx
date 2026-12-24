import ColorizeIcon from '@mui/icons-material/Colorize'
import DeleteIcon from '@mui/icons-material/Delete'
import { Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import type { ExtractedTile } from '../../../model/types'
import type { GroupDraft, TileOverride } from '../types'
import { normalizeColorHex } from '../../../model/tilePixels'
import { inspectorFieldSx, miniActionSx, pixelModeButtonSx } from './tilesetEditorStyles'
import { PixelEditorCanvas, type PixelEditMode } from './PixelEditorCanvas'

type PixelsTabProps = {
  selectedTile: ExtractedTile
  selectedTileId: number
  activeGroup: GroupDraft
  activeOverride: TileOverride
  sourceImageUrl?: string
  tileWidth: number
  tileHeight: number
  pixelEditMode: PixelEditMode
  setPixelEditMode: (mode: PixelEditMode) => void
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
}

/** Deleted pixels and blocked colors of the selected tile, and the offset of a tile that was just imported. */
export function PixelsTab({
  selectedTile,
  selectedTileId,
  activeGroup,
  activeOverride,
  sourceImageUrl,
  tileWidth,
  tileHeight,
  pixelEditMode,
  setPixelEditMode,
  onUpdateTileOverride,
}: PixelsTabProps) {
  // The offset moves the region on the chosen PNG. A tile of the tileset has no such region.
  const canMoveRegion = !String(selectedTile.hash).startsWith('existing-')
  const sourceOffsetX = Number(activeOverride.sourceOffsetX ?? 0)
  const sourceOffsetY = Number(activeOverride.sourceOffsetY ?? 0)
  const blockedColors = activeOverride.blockedColors ?? []
  const deletedPixels = activeOverride.deletedPixels ?? []

  const addBlockedColor = (color: string) => {
    const normalized = normalizeColorHex(color)
    if (!normalized || blockedColors.includes(normalized)) return
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      blockedColors: [...blockedColors, normalized],
    })
  }

  const removeBlockedColor = (color: string) => {
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      blockedColors: blockedColors.filter((candidate) => candidate !== color),
    })
  }

  const toggleDeletedPixel = (x: number, y: number) => {
    const key = `${x},${y}`
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      deletedPixels: deletedPixels.includes(key)
        ? deletedPixels.filter((candidate) => candidate !== key)
        : [...deletedPixels, key],
    })
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, minWidth: 0, overflowX: 'hidden' }}>
      <PixelEditorCanvas
        tile={selectedTile}
        tileWidth={tileWidth}
        tileHeight={tileHeight}
        sourceImageUrl={sourceImageUrl}
        sourceOffsetX={sourceOffsetX}
        sourceOffsetY={sourceOffsetY}
        blockedColors={blockedColors}
        deletedPixels={deletedPixels}
        mode={pixelEditMode}
        onTogglePixel={toggleDeletedPixel}
        onPickColor={addBlockedColor}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: canMoveRegion ? '58px 58px minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 1, alignItems: 'end', minWidth: 0 }}>
        {canMoveRegion ? (
          <>
            <TextField label="X" variant="standard" size="small" type="number" value={sourceOffsetX} onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { sourceOffsetX: Number(event.target.value) || 0 })} sx={inspectorFieldSx} />
            <TextField label="Y" variant="standard" size="small" type="number" value={sourceOffsetY} onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { sourceOffsetY: Number(event.target.value) || 0 })} sx={inspectorFieldSx} />
          </>
        ) : null}
        <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end', minWidth: 0, flexWrap: 'wrap' }}>
          <Tooltip title="Delete pixel">
            <IconButton onClick={() => setPixelEditMode('delete')} sx={pixelModeButtonSx(pixelEditMode === 'delete')}>
              <DeleteIcon sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Block color">
            <IconButton onClick={() => setPixelEditMode('color')} sx={pixelModeButtonSx(pixelEditMode === 'color')}>
              <ColorizeIcon sx={{ fontSize: 17 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
        {blockedColors.length > 0 ? (
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', minWidth: 0 }}>
            {blockedColors.map((color) => (
              <Button key={color} onClick={() => removeBlockedColor(color)} sx={{ ...miniActionSx, gap: 0.75, maxWidth: '100%', overflow: 'hidden' }}>
                <Box sx={{ width: 12, height: 12, borderRadius: '2px', bgcolor: color, border: '1px solid rgba(255,255,255,0.18)' }} />
                {color}
              </Button>
            ))}
          </Box>
        ) : (
          <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>No blocked colors.</Typography>
        )}
      </Box>
    </Box>
  )
}
