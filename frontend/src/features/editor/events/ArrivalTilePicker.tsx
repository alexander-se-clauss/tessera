import { Box } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { drawMapThumbnail } from '../groups/drawMapThumbnail'
import type { GameMap, SelectedCell, Tileset } from '../model/types'
import { rectangleCanvasPatternSx } from '../theme/canvasPattern'

/** Pixels per tile. Whole multiples of 16 keep the usual pixel art sharp. */
const MIN_SCALE = 32
const MAX_SCALE = 128
const SCALE_STEP = 16
const PADDING = 24

/** The largest scale that shows the whole map. A map that is too large even for the smallest one scrolls. */
function fittingScale(map: { width: number; height: number }, view: { width: number; height: number }) {
  const fitting = Math.min((view.width - 2 * PADDING) / map.width, (view.height - 2 * PADDING) / map.height)
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.floor(fitting / SCALE_STEP) * SCALE_STEP))
}

type ArrivalTilePickerProps = {
  map: GameMap
  tilesets: Tileset[]
  selected: SelectedCell | null
  onSelect: (cell: SelectedCell) => void
}

/** Shows the map as large as possible. A click chooses the tile. */
export function ArrivalTilePicker({ map, tilesets, selected, onSelect }: ArrivalTilePickerProps) {
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const [view, setView] = useState({ width: 0, height: 0 })
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const scale = fittingScale(map, view)

  useEffect(() => {
    if (!frame) return
    const measure = () => setView({ width: frame.clientWidth, height: frame.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [frame])

  useEffect(() => {
    if (!canvas) return
    const drawing = new AbortController()
    void drawMapThumbnail(canvas, map.layers, tilesets, scale, drawing.signal)
    return () => drawing.abort()
  }, [canvas, map, scale, tilesets])

  // Shows the saved tile of a map that is too large. A tile that was just clicked is visible already.
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || !selected || view.width === 0) return
    scroller.scrollLeft = PADDING + (selected.x + 0.5) * scale - view.width / 2
    scroller.scrollTop = PADDING + (selected.y + 0.5) * scale - view.height / 2
  }, [scale, view]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // The frame has the corners, so they are the same for every size of the map.
    <Box
      ref={setFrame} data-testid="arrival-frame"
      sx={{ position: 'relative', minWidth: 0, minHeight: 0, overflow: 'hidden', borderRadius: '16px', boxShadow: '0 24px 70px rgba(0,0,0,0.45)', ...rectangleCanvasPatternSx }}
    >
      <Box ref={scrollRef} sx={{ position: 'absolute', inset: 0, overflow: 'auto', display: 'flex', scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.12) transparent' }}>
        <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', p: `${PADDING}px`, minWidth: 'max-content', minHeight: 'max-content' }}>
          <Box sx={{ position: 'relative', width: map.width * scale, height: map.height * scale }}>
            <canvas
              ref={setCanvas} width={map.width * scale} height={map.height * scale} aria-label="Arrival tile"
              style={{ cursor: 'crosshair', display: 'block' }}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                const x = Math.floor((event.clientX - rect.left) / scale)
                const y = Math.floor((event.clientY - rect.top) / scale)
                if (x >= 0 && y >= 0 && x < map.width && y < map.height) onSelect({ x, y })
              }}
            />
            <Box
              sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: 'linear-gradient(rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.14) 1px, transparent 1px)' }}
              style={{ backgroundSize: `${scale}px ${scale}px` }}
            />
            {selected && (
              <Box
                role="img" aria-label="Selected arrival tile"
                sx={{ position: 'absolute', pointerEvents: 'none', boxShadow: 'inset 0 0 0 2px #5d9eff', bgcolor: 'rgba(93,158,255,0.3)' }}
                style={{ left: selected.x * scale, top: selected.y * scale, width: scale, height: scale }}
              />
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
