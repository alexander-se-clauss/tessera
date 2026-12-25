import AddIcon from '@mui/icons-material/Add'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import GridOnIcon from '@mui/icons-material/GridOn'
import PanToolIcon from '@mui/icons-material/PanTool'
import RemoveIcon from '@mui/icons-material/Remove'
import { Box, Button, TextField, Tooltip, Typography } from '@mui/material'
import { useState, type MouseEvent } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { regionsAt, type SourceRegion } from '../sourceRegionTiles'
import type { UsedRegion } from '../usedRegions'
import { EditorToolbar, EditorToolbarButton, EditorToolbarLabel } from '../../../components/EditorToolbar'
import { useCanvasViewport } from '../../../hooks/useCanvasViewport'
import { placeOnImage } from '../uploadedTile'
import { miniActionSx } from '../../../components/miniActionSx'
import { EmptySurface } from './EmptySurface'
import { SelectionBar } from './SelectionBar'
import { previewPatternSx } from './tilesetEditorStyles'
import { UsedRegions } from './UsedRegions'

const GRID_COLOR = 'rgba(240,245,255,0.16)'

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
  onCancelPicking,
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
  onCancelPicking: () => void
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
  const {
    viewportRef,
    zoom,
    panX,
    panY,
    panning,
    fitToView,
    updateZoom,
    clientToContentPoint,
    startPan,
    movePan,
    stopPan,
  } = useCanvasViewport({ contentWidth: imageWidth, contentHeight: imageHeight })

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
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: '100%', minHeight: 0, flex: 1 }}>
      {picking ? (
        <Box role="status" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5, flexShrink: 0, borderRadius: '8px', bgcolor: 'rgba(93,158,255,0.10)', px: 1.5, py: 0.5 }}>
          <Typography sx={{ fontSize: 12, color: '#5d9eff' }}>
            {picking === 'frame' ? 'Click the image to add a frame to the selected tile.' : 'Click the image to choose the tile of the state.'}
          </Typography>
          <Button onClick={onCancelPicking} sx={miniActionSx}>Cancel (Esc)</Button>
        </Box>
      ) : null}
        <EditorToolbar sx={{ alignSelf: 'center', maxWidth: '100%', overflowX: 'auto', flexShrink: 0, gap: 1.5 }}>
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

          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <Tooltip title="Snap to grid">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<GridOnIcon />} label="Snap to grid" active={isSnapping} onClick={() => onChangeSnapping(!isSnapping)} />
              </Box>
            </Tooltip>
            <Tooltip title="Pan">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<PanToolIcon />} label="Pan" active={panMode} onClick={() => setPanMode((current) => !current)} />
              </Box>
            </Tooltip>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title="Zoom out">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<RemoveIcon />} label="Zoom out" onClick={() => updateZoom(zoom - 0.25)} />
              </Box>
            </Tooltip>
            <EditorToolbarLabel text={`${Math.round(zoom * 100)}%`} width={60} />
            <Tooltip title="Zoom in">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<AddIcon />} label="Zoom in" onClick={() => updateZoom(zoom + 0.25)} />
              </Box>
            </Tooltip>
            <Tooltip title="Fit to view">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<FitScreenIcon />} label="Fit to view" onClick={fitToView} />
              </Box>
            </Tooltip>
          </Box>
        </EditorToolbar>
      <Box
        ref={viewportRef}
        onContextMenu={(event) => event.preventDefault()}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          setHoveredRegions([])
          handleMouseUp()
        }}
        sx={{ width: '100%', flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative', ...previewPatternSx, ...(picking && { outline: '2px solid #5d9eff', outlineOffset: -2 }) }}
      >
        <Box
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          sx={{
            position: 'absolute',
            left: panX,
            top: panY,
            width: imageWidth,
            height: imageHeight,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            cursor: panning || matrixDragging ? 'grabbing' : panMode ? 'grab' : picking ? 'copy' : 'crosshair',
          }}
        >
          <Box
            component="img"
            src={imageUrl}
            onError={() => setHasFailed(true)}
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            sx={{ display: 'block', width: imageWidth, height: imageHeight, imageRendering: 'pixelated' }}
          />
          {isSnapping && (
            <Box
              data-testid="tile-grid"
              sx={{
                position: 'absolute',
                left: 0,
                top: 0,
                // Only complete tiles can be selected.
                width: Math.floor(imageWidth / gridW) * gridW,
                height: Math.floor(imageHeight / gridH) * gridH,
                pointerEvents: 'none',
                backgroundImage: `linear-gradient(${GRID_COLOR} ${1 / zoom}px, transparent 0), linear-gradient(90deg, ${GRID_COLOR} ${1 / zoom}px, transparent 0)`,
                backgroundSize: `${gridW}px ${gridH}px`,
              }}
            />
          )}
          <UsedRegions regions={usedRegions} imageWidth={imageWidth} imageHeight={imageHeight} zoom={zoom} />
          {firstHovered && lastHovered ? (
            <Box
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
                key={tile.id}
                sx={{
                  position: 'absolute',
                  left: x,
                  top: y,
                  width: gridW,
                  height: gridH,
                  pointerEvents: 'none',
                  bgcolor: 'rgba(93,158,255,0.42)',
                  outline: '2px solid #5d9eff',
                  outlineOffset: -1,
                }}
              />
            )
          })}
        </Box>
        {!picking && selectedTileIds.length > 0 && (
          <SelectionBar count={selectedTileIds.length} target={target} onAdd={onAddSelected} onClear={onClearSelected} />
        )}
        {!picking && !selectedTileIds.length && showHint && (
          <Typography sx={selectHintSx}>Click the image to select tiles</Typography>
        )}
      </Box>
    </Box>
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
