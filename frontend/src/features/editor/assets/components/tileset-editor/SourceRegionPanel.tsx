import { Box, TextField, Typography } from '@mui/material'
import { selectedRegionSx } from '../../../components/assetDialogStyles'
import { AssetCanvas } from '../../../components/AssetCanvas'
import { useState, type MouseEvent } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { regionsAt, type SourceRegion } from '../sourceRegionTiles'
import type { UsedRegion } from '../usedRegions'
import { useCanvasViewport } from '../../../hooks/useCanvasViewport'
import { placeOnImage } from '../uploadedTile'
import { EmptySurface } from '../../../components/EmptySurface'
import { SelectionBar } from './SelectionBar'
import { UsedRegions } from './UsedRegions'

export function SourceRegionPanel({
  imageUrl,
  imageWidth,
  imageHeight,
  gridW,
  gridH,
  tiles,
  selectedTileIds,
  usedRegions,
  isSnapping,
  onChangeSnapping,
  picking,
  onToggleSourceRegion,
  onPickRegion,
  target,
  onAddSelected,
  onClearSelected,
}: {
  imageUrl: string
  imageWidth: number
  imageHeight: number
  gridW: number
  gridH: number
  tiles: ExtractedTile[]
  selectedTileIds: number[]
  /** Regions that are already in a group. */
  usedRegions: UsedRegion[]
  /** Regions start at the tile grid instead of at any pixel. */
  isSnapping: boolean
  onChangeSnapping: (isSnapping: boolean) => void
  /** What the next click is used for. Without it, a click selects regions. */
  picking: 'frame' | 'state' | null
  onToggleSourceRegion: (regions: SourceRegion[]) => void
  onPickRegion: (region: SourceRegion) => void
  /** The group for the selected regions, or null if no tileset is chosen. */
  target: string | null
  onAddSelected: () => void
  onClearSelected: () => void
}) {
  const [matrixCols, setMatrixCols] = useState(1)
  const [matrixRows, setMatrixRows] = useState(1)
  const [hoveredRegions, setHoveredRegions] = useState<SourceRegion[]>([])
  const [hasFailed, setHasFailed] = useState(false)
  const [panMode, setPanMode] = useState(false)
  /** The hint is only needed until something was selected. */
  const [showHint, setShowHint] = useState(true)
  const [matrixDragging, setMatrixDragging] = useState(false)
  const viewport = useCanvasViewport({ contentWidth: imageWidth, contentHeight: imageHeight })
  const { zoom, panning, clientToContentPoint, startPan, movePan, stopPan } = viewport

  /** The regions that a click selects, or the one that it picks. */
  const regionsFromMouse = (event: MouseEvent<HTMLDivElement>) => {
    const point = imagePointFromMouse(event)
    if (!point) return []
    return regionsAt(point, {
      image: { width: imageWidth, height: imageHeight },
      tile: { width: gridW, height: gridH },
      columns: picking ? 1 : matrixCols,
      rows: picking ? 1 : matrixRows,
      isSnapping,
    })
  }

  const imagePointFromMouse = (event: MouseEvent<HTMLDivElement>) => {
    const point = clientToContentPoint(event.clientX, event.clientY)
    if (!point) return null
    const x = Math.floor(point.x)
    const y = Math.floor(point.y)
    if (x < 0 || y < 0 || x >= imageWidth || y >= imageHeight) return null
    return { x, y }
  }

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    if (panMode || panning) return
    const regions = regionsFromMouse(event)
    if (!regions.length) return
    if (picking) {
      onPickRegion(regions[0])
      return
    }
    setShowHint(false)
    onToggleSourceRegion(regions)
  }

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (!panMode && event.button === 0 && !picking) {
      event.preventDefault()
      setMatrixDragging(true)
      setHoveredRegions(regionsFromMouse(event))
      return
    }
    if (!panMode && event.button !== 2) return
    startPan(event)
  }

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (movePan(event)) {
      return
    }
    setHoveredRegions(regionsFromMouse(event))
  }

  const handleMouseUp = () => {
    setMatrixDragging(false)
    stopPan()
  }

  const [firstHovered] = hoveredRegions
  const lastHovered = hoveredRegions.at(-1)

  if (hasFailed) return <EmptySurface message="This image cannot be loaded. Choose another one, or upload it again." />

  return (
    <AssetCanvas
      viewport={viewport} imageUrl={imageUrl} imageWidth={imageWidth} imageHeight={imageHeight} alt="Tileset source"
      gridW={gridW} gridH={gridH} gridId="tile-grid" isSnapping={isSnapping} onChangeSnapping={onChangeSnapping}
      onError={() => setHasFailed(true)} picking={!!picking}
      panMode={panMode} onPan={() => setPanMode(current => !current)}
      cursor={panning || matrixDragging ? 'grabbing' : panMode ? 'grab' : picking ? 'copy' : 'crosshair'}
      onImageClick={handleClick} onImageDown={handleMouseDown} onImageMove={handleMouseMove}
      onMouseUp={handleMouseUp} onMouseLeave={() => { setHoveredRegions([]); handleMouseUp() }}
      tools={
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Typography sx={{ fontSize: 11, color: '#8b949e', whiteSpace: 'nowrap' }}>Tiles per click</Typography>
          <TextField
            type="number"
            size="small"
            value={matrixCols}
            onChange={(event) => setMatrixCols(Math.max(1, Math.min(32, Number(event.target.value) || 1)))}
            slotProps={{ input: { inputProps: { min: 1, max: 32, step: 1 } } }}
            sx={toolbarNumberFieldSx}
          />
          <Typography sx={{ fontSize: 11, color: '#667383' }}>x</Typography>
          <TextField
            type="number"
            size="small"
            value={matrixRows}
            onChange={(event) => setMatrixRows(Math.max(1, Math.min(32, Number(event.target.value) || 1)))}
            slotProps={{ input: { inputProps: { min: 1, max: 32, step: 1 } } }}
            sx={toolbarNumberFieldSx}
          />
        </Box>
      }
      floating={<>
        {!picking && selectedTileIds.length > 0 && (
          <SelectionBar count={selectedTileIds.length} target={target} onAdd={onAddSelected} onClear={onClearSelected} />
        )}
        {!picking && !selectedTileIds.length && showHint && (
          <Typography sx={selectHintSx}>Click the image to select tiles</Typography>
        )}
      </>}
    >
      <UsedRegions regions={usedRegions} imageWidth={imageWidth} imageHeight={imageHeight} zoom={zoom} />
      {firstHovered && lastHovered ? (
        <Box data-region="hovered"
          sx={{
            position: 'absolute',
            left: firstHovered.sourceX,
            top: firstHovered.sourceY,
            width: lastHovered.sourceX + gridW - firstHovered.sourceX,
            height: lastHovered.sourceY + gridH - firstHovered.sourceY,
            pointerEvents: 'none',
            bgcolor: picking ? 'rgba(93,158,255,0.20)' : 'rgba(93,158,255,0.16)',
            outline: picking ? '2px solid rgba(93,158,255,0.95)' : '2px solid rgba(93,158,255,0.85)',
            outlineOffset: -1,
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.45) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.45) 1px, transparent 1px)
            `,
            backgroundSize: `${gridW}px ${gridH}px`,
          }}
        />
      ) : null}
      {tiles.map((tile) => {
        const place = placeOnImage(tile)
        if (!place) return null
        const { x, y } = place
        const selected = selectedTileIds.includes(tile.id)
        if (!selected) return null
        return (
          <Box
            key={tile.id} data-region="selected"
            sx={{
              position: 'absolute',
              left: x,
              top: y,
              width: gridW,
              height: gridH,
              pointerEvents: 'none',
              ...selectedRegionSx(zoom),
            }}
          />
        )
      })}
    </AssetCanvas>
  )
}

const selectHintSx = {
  position: 'absolute',
  bottom: 16,
  left: '50%',
  transform: 'translateX(-50%)',
  px: 2,
  py: 1,
  borderRadius: '999px',
  whiteSpace: 'nowrap',
  fontSize: 12,
  color: 'rgba(240,245,255,0.92)',
  bgcolor: 'rgba(18,24,32,0.72)',
  backdropFilter: 'blur(14px)',
  pointerEvents: 'none',
}

const toolbarNumberFieldSx = {
  width: 54,
  '& .MuiOutlinedInput-root': {
    height: 34,
    borderRadius: '10px',
    background: 'rgba(255,255,255,0.035)',
    color: '#d6dee8',
    '& fieldset': {
      borderColor: 'rgba(255,255,255,0.12)',
    },
    '&:hover fieldset': {
      borderColor: 'rgba(255,255,255,0.12)',
    },
    '&.Mui-focused fieldset': {
      borderColor: 'rgba(255,255,255,0.12)',
    },
  },
  '& .MuiInputBase-input': {
    py: 0,
    px: 1,
    fontSize: 12,
    textAlign: 'center',
  },
} as const
