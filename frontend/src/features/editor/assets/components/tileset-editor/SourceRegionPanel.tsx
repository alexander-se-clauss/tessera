import { Box, TextField, Typography } from '@mui/material'
import { selectedRegionSx } from '../../../components/assetDialogStyles'
import { AssetCanvas } from '../../../components/AssetCanvas'
import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { MAX_REGIONS_PER_SIDE, regionsAt, regionsBetween, type SourceRegion } from '../sourceRegionTiles'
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
  onSelectRegions,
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
  /** Replaces the selection. With `isToggle`, the same regions again clear it. */
  onSelectRegions: (regions: SourceRegion[], isToggle: boolean) => void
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
  /** Where the button was pressed, on the screen and on the image. */
  const [dragStart, setDragStart] = useState<{ clientX: number; clientY: number; x: number; y: number } | null>(null)
  /** A corner of the rectangle for the next Shift and click. */
  const anchorRef = useRef<{ x: number; y: number } | null>(null)
  /** The browser also sends a click at the end of a drag. */
  const ignoresClickRef = useRef(false)
  const viewport = useCanvasViewport({ contentWidth: imageWidth, contentHeight: imageHeight })
  const { zoom, panning, clientToContentPoint, startPan, movePan, stopPan } = viewport

  const area = { image: { width: imageWidth, height: imageHeight }, tile: { width: gridW, height: gridH }, isSnapping }

  /** The regions that a click selects, or the one that it picks. */
  const regionsAtPoint = (point: { x: number; y: number }) => regionsAt(point, { ...area, columns: picking ? 1 : matrixCols, rows: picking ? 1 : matrixRows })
  const regionsFromMouse = (event: MouseEvent<HTMLDivElement>) => {
    const point = imagePointFromMouse(event)
    return point ? regionsAtPoint(point) : []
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
    if (ignoresClickRef.current) {
      ignoresClickRef.current = false
      return
    }
    if (event.button !== 0) return
    if (panMode || panning) return
    const regions = regionsFromMouse(event)
    if (!regions.length) return
    if (picking) {
      onPickRegion(regions[0])
      return
    }
    setShowHint(false)
    const point = imagePointFromMouse(event)
    if (event.shiftKey && anchorRef.current && point) {
      onSelectRegions(regionsBetween(anchorRef.current, point, area), false)
      return
    }
    anchorRef.current = point
    onSelectRegions(regions, true)
  }

  /** The regions of a drag, or null for a click with a slightly moved mouse. */
  const draggedRegions = (event: { clientX: number; clientY: number }) => {
    const point = clientToContentPoint(event.clientX, event.clientY)
    if (!dragStart || !point) return null
    if (Math.hypot(event.clientX - dragStart.clientX, event.clientY - dragStart.clientY) < MIN_DRAG_DISTANCE) return null
    const regions = regionsBetween(dragStart, { x: Math.floor(point.x), y: Math.floor(point.y) }, area)
    return regions.length > 1 ? regions : null
  }
  const moveDrag = useEffectEvent((event: globalThis.MouseEvent) => {
    setHoveredRegions(draggedRegions(event) ?? (dragStart ? regionsAtPoint(dragStart) : []))
  })
  const endDrag = useEffectEvent((event: globalThis.MouseEvent) => {
    const regions = draggedRegions(event)
    setDragStart(null)
    if (!regions) return
    ignoresClickRef.current = true
    anchorRef.current = dragStart
    setHoveredRegions([])
    setShowHint(false)
    onSelectRegions(regions, false)
  })
  const isDragging = dragStart !== null
  useEffect(() => {
    if (!isDragging) return
    // The mouse can leave the image during a drag.
    const move = (event: globalThis.MouseEvent) => moveDrag(event)
    const end = (event: globalThis.MouseEvent) => endDrag(event)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', end)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', end)
    }
  }, [isDragging])

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    ignoresClickRef.current = false
    if (!panMode && event.button === 0 && !picking) {
      event.preventDefault()
      const point = imagePointFromMouse(event)
      if (point) setDragStart({ clientX: event.clientX, clientY: event.clientY, ...point })
      setHoveredRegions(regionsFromMouse(event))
      return
    }
    if (!panMode && event.button !== 2) return
    startPan(event)
  }

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (movePan(event) || isDragging) return
    setHoveredRegions(regionsFromMouse(event))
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
      cursor={panning ? 'grabbing' : panMode ? 'grab' : picking ? 'copy' : 'crosshair'}
      onImageClick={handleClick} onImageDown={handleMouseDown} onImageMove={handleMouseMove}
      onMouseUp={stopPan} onMouseLeave={() => { if (!isDragging) setHoveredRegions([]); stopPan() }}
      tools={
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
          <Typography sx={{ fontSize: 11, color: '#8b949e', whiteSpace: 'nowrap' }}>Tiles per click</Typography>
          <TextField
            type="number"
            value={matrixCols}
            onChange={(event) => setMatrixCols(Math.max(1, Math.min(MAX_REGIONS_PER_SIDE, Number(event.target.value) || 1)))}
            slotProps={{ input: { inputProps: { min: 1, max: MAX_REGIONS_PER_SIDE, step: 1 } } }}
            sx={{ width: 54 }}
          />
          <Typography sx={{ fontSize: 11, color: '#667383' }}>x</Typography>
          <TextField
            type="number"
            value={matrixRows}
            onChange={(event) => setMatrixRows(Math.max(1, Math.min(MAX_REGIONS_PER_SIDE, Number(event.target.value) || 1)))}
            slotProps={{ input: { inputProps: { min: 1, max: MAX_REGIONS_PER_SIDE, step: 1 } } }}
            sx={{ width: 54 }}
          />
        </Box>
      }
      floating={<>
        {!picking && selectedTileIds.length > 0 && (
          <SelectionBar count={selectedTileIds.length} target={target} onAdd={onAddSelected} onClear={onClearSelected} />
        )}
        {!picking && !selectedTileIds.length && showHint && (
          <Typography sx={selectHintSx}>Click or drag on the image to select tiles</Typography>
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

/** In pixels of the screen. A shorter one is a click. */
const MIN_DRAG_DISTANCE = 4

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
