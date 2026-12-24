import AddIcon from '@mui/icons-material/Add'
import AdjustIcon from '@mui/icons-material/Adjust'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import PanToolIcon from '@mui/icons-material/PanTool'
import RemoveIcon from '@mui/icons-material/Remove'
import { Box, Button, TextField, Tooltip, Typography } from '@mui/material'
import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { EditorToolbar, EditorToolbarButton, EditorToolbarLabel, EditorToolbarSeparator } from '../../../components/EditorToolbar'
import { useCanvasViewport } from '../../../hooks/useCanvasViewport'
import { miniActionSx, previewPatternSx } from './tilesetEditorStyles'

export function SourceRegionPanel({
  toolbarContent,
  imageUrl,
  imageWidth,
  imageHeight,
  gridW,
  gridH,
  tiles,
  selectedTileIds,
  picking,
  onCancelPicking,
  onToggleSourceRegion,
  onPickRegion,
  onAssignSelected,
  assignDisabled,
}: {
  toolbarContent?: ReactNode
  imageUrl: string
  imageWidth: number
  imageHeight: number
  gridW: number
  gridH: number
  tiles: ExtractedTile[]
  selectedTileIds: number[]
  /** What the next click is used for. Without it, a click selects regions. */
  picking: 'frame' | 'state' | null
  onCancelPicking: () => void
  onToggleSourceRegion: (regions: Array<{ sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }>) => void
  onPickRegion: (region: { sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }) => void
  onAssignSelected: () => void
  assignDisabled: boolean
}) {
  const imageRef = useRef<HTMLImageElement | null>(null)
  const [matrixCols, setMatrixCols] = useState(1)
  const [matrixRows, setMatrixRows] = useState(1)
  const [hoverAnchor, setHoverAnchor] = useState<{ x: number; y: number } | null>(null)
  const [panMode, setPanMode] = useState(false)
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
  const matrixW = Math.max(1, matrixCols) * gridW
  const matrixH = Math.max(1, matrixRows) * gridH

  const cropRegion = (sourceX: number, sourceY: number, width = gridW, height = gridH) => {
    const image = imageRef.current
    if (!image) return ''
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(image, sourceX, sourceY, width, height, 0, 0, width, height)
    return canvas.toDataURL('image/png')
  }

  const anchorFromMouse = (event: MouseEvent<HTMLDivElement>) => {
    const point = imagePointFromMouse(event)
    if (!point) return null
    const maxX = Math.max(0, imageWidth - matrixW)
    const maxY = Math.max(0, imageHeight - matrixH)
    return {
      x: Math.max(0, Math.min(maxX, point.x)),
      y: Math.max(0, Math.min(maxY, point.y)),
    }
  }

  const singleTileAnchorFromMouse = (event: MouseEvent<HTMLDivElement>) => {
    const point = imagePointFromMouse(event)
    if (!point) return null
    return {
      x: Math.max(0, Math.min(Math.max(0, imageWidth - gridW), point.x)),
      y: Math.max(0, Math.min(Math.max(0, imageHeight - gridH), point.y)),
    }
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
    if (picking) {
      const anchor = singleTileAnchorFromMouse(event)
      if (!anchor) return
      onPickRegion({ sourceX: anchor.x, sourceY: anchor.y, width: gridW, height: gridH, imageUrl: cropRegion(anchor.x, anchor.y) })
      return
    }
    const anchor = anchorFromMouse(event)
    if (!anchor) return
    const regions: Array<{ sourceX: number; sourceY: number; width: number; height: number; imageUrl: string }> = []
    for (let row = 0; row < matrixRows; row += 1) {
      for (let col = 0; col < matrixCols; col += 1) {
        const sourceX = anchor.x + col * gridW
        const sourceY = anchor.y + row * gridH
        regions.push({ sourceX, sourceY, width: gridW, height: gridH, imageUrl: cropRegion(sourceX, sourceY) })
      }
    }
    onToggleSourceRegion(regions)
  }

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (!panMode && event.button === 0 && !picking) {
      event.preventDefault()
      setMatrixDragging(true)
      setHoverAnchor(anchorFromMouse(event))
      return
    }
    if (!panMode && event.button !== 2) return
    startPan(event)
  }

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (movePan(event)) {
      return
    }
    if (matrixDragging) {
      setHoverAnchor(anchorFromMouse(event))
      return
    }
    setHoverAnchor(picking ? singleTileAnchorFromMouse(event) : anchorFromMouse(event))
  }

  const handleMouseUp = () => {
    setMatrixDragging(false)
    stopPan()
  }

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
      <Box sx={{ display: 'grid', gridTemplateColumns: toolbarContent ? 'auto minmax(0, 1fr)' : '1fr', alignItems: 'center', width: '100%', flexShrink: 0, columnGap: 1.5 }}>
        {toolbarContent ? (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 0 }}>
            {toolbarContent}
          </Box>
        ) : null}
        <EditorToolbar sx={{ justifySelf: 'center', maxWidth: '100%', overflowX: 'auto', minHeight: 40, py: 0 }}>
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
            <Typography sx={{ fontSize: 11, color: '#8b949e', whiteSpace: 'nowrap' }}>Matrix</Typography>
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

          <EditorToolbarSeparator />

          <Box sx={{ display: 'flex' }}>
            <Tooltip title="Pan">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<PanToolIcon />} label="Pan" active={panMode} onClick={() => setPanMode((current) => !current)} />
              </Box>
            </Tooltip>
          </Box>

          <EditorToolbarSeparator />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <Tooltip title="Zoom out">
              <Box sx={{ display: 'inline-flex' }}>
                <EditorToolbarButton icon={<RemoveIcon />} label="Zoom out" onClick={() => updateZoom(zoom - 0.25)} />
              </Box>
            </Tooltip>
            <EditorToolbarLabel text={`${Math.round(zoom * 100)}%`} width={72} />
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

          <EditorToolbarSeparator />
          <Tooltip title="Assign selected">
            <Box sx={{ display: 'inline-flex' }}>
              <EditorToolbarButton icon={<AdjustIcon />} label="Assign selected" disabled={assignDisabled || selectedTileIds.length === 0} onClick={onAssignSelected} />
            </Box>
          </Tooltip>
        </EditorToolbar>
      </Box>
      <Box
        ref={viewportRef}
        onContextMenu={(event) => event.preventDefault()}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          setHoverAnchor(null)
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
            ref={imageRef}
            src={imageUrl}
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            sx={{ display: 'block', width: imageWidth, height: imageHeight, imageRendering: 'pixelated' }}
          />
          {hoverAnchor ? (
            <Box
              sx={{
                position: 'absolute',
                left: hoverAnchor.x,
                top: hoverAnchor.y,
                width: picking ? gridW : matrixW,
                height: picking ? gridH : matrixH,
                pointerEvents: 'none',
                bgcolor: picking ? 'rgba(93,158,255,0.20)' : 'rgba(77,156,255,0.16)',
                outline: picking ? '2px solid rgba(93,158,255,0.95)' : '2px solid rgba(77,156,255,0.85)',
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
            const occurrence = tile.sourceOccurrences[0]
            if (!occurrence) return null
            const x = occurrence.x
            const y = occurrence.y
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
                  bgcolor: 'rgba(77,156,255,0.42)',
                  outline: '2px solid #4d9cff',
                  outlineOffset: -1,
                }}
              />
            )
          })}
        </Box>
      </Box>
    </Box>
  )
}

const toolbarNumberFieldSx = {
  width: 54,
  '& .MuiOutlinedInput-root': {
    height: 40,
    borderRadius: '8px',
    background: '#111923',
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
