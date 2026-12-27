import { Box } from '@mui/material'
import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import type { SelectedCell } from '../model/types'
import { CANVAS_TOOLS_SPACE } from './EditorToolbar'

export type MapKeyboardActions = {
  /** Uses the active tool in the cell. */
  onUseCell: (x: number, y: number) => void
  /** The position is a point of the window inside of the cell. */
  onOpenCellMenu: (left: number, top: number, x: number, y: number) => void
}

type MapCursorProps = MapKeyboardActions & {
  map: { name: string; width: number; height: number }
  /** The cells. They do not render again when the cursor moves. */
  children: ReactNode
}

const STEPS: Partial<Record<string, SelectedCell>> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}
const VIEW_MARGIN = 16

const frame = (inset: number, color: string) => (
  `<rect x="${inset}" y="${inset}" width="${MAP_CELL_DISPLAY_SIZE - 2 * inset}" height="${MAP_CELL_DISPLAY_SIZE - 2 * inset}" fill="none" stroke="${color}" stroke-width="2"/>`
)
/** The dark line keeps the frame visible on bright tiles. */
const CURSOR_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_CELL_DISPLAY_SIZE}" height="${MAP_CELL_DISPLAY_SIZE}">${frame(3, '#0d1117')}${frame(1, tok.accent.main)}</svg>`,
)}")`

const cellAt = (grid: HTMLElement | null, x: number, y: number) => grid?.querySelector(`[data-cx="${x}"][data-cy="${y}"]`)

/** Makes the map one stop of the Tab key, with a cell cursor for the arrow keys. */
export function MapCursor({ map, children, onUseCell, onOpenCellMenu }: MapCursorProps) {
  const [position, setPosition] = useState<SelectedCell>({ x: 0, y: 0 })
  /** Whoever uses the mouse does not need the cursor. */
  const [isShown, setIsShown] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const cellId = useId()

  // The map can have become smaller, or another one can be open.
  const x = Math.min(position.x, map.width - 1)
  const y = Math.min(position.y, map.height - 1)

  useEffect(() => {
    if (isShown) cellAt(gridRef.current, x, y)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [isShown, x, y])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return
    const step = STEPS[event.key]
    const opensMenu = event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)
    const usesTool = event.key === 'Enter' || event.key === ' '
    if (!step && !opensMenu && !usesTool) return

    event.preventDefault()
    setIsShown(true)
    if (step) {
      setPosition({ x: Math.max(0, Math.min(x + step.x, map.width - 1)), y: Math.max(0, Math.min(y + step.y, map.height - 1)) })
    } else if (event.repeat) {
      return
    } else if (usesTool) {
      onUseCell(x, y)
    } else {
      const cell = cellAt(gridRef.current, x, y)
      if (!cell) return
      const { left, top, width, height } = cell.getBoundingClientRect()
      onOpenCellMenu(left + width / 2, top + height / 2, x, y)
    }
  }

  const handleMouseDown = (event: MouseEvent) => {
    setIsShown(false)
    const cell = (event.target as Element).closest<HTMLElement>('[data-cx]')
    if (cell) setPosition({ x: Number(cell.dataset.cx), y: Number(cell.dataset.cy) })
  }

  const handleBlur = (event: FocusEvent) => {
    // It stays while only another window has the focus.
    if (document.activeElement !== event.currentTarget) setIsShown(false)
  }

  return (
    <Box
      ref={gridRef} role="grid" tabIndex={0} aria-label={`Map ${map.name}`} aria-colcount={map.width} aria-rowcount={map.height}
      aria-activedescendant={cellId} aria-keyshortcuts="Enter Space Shift+F10"
      onKeyDown={handleKeyDown} onMouseDown={handleMouseDown} onBlur={handleBlur}
      onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setIsShown(true) }}
      sx={{
        position: 'absolute', inset: 0, outline: 'none',
        // The toolbar floats above the lower edge of the map area.
        '& [data-cx]': { scrollMargin: `${VIEW_MARGIN}px ${VIEW_MARGIN}px ${CANVAS_TOOLS_SPACE}px` },
      }}
    >
      {children}
      <Box role="row" aria-rowindex={y + 1}>
        {/* Covers the whole map and moves only its picture. If its size or place changed, the browser would sort the layers of all tile canvases again. */}
        <Box
          id={cellId} role="gridcell" aria-colindex={x + 1} aria-label={`Column ${x}, row ${y}`}
          data-testid="map-cursor"
          sx={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none', backgroundImage: CURSOR_IMAGE, backgroundRepeat: 'no-repeat' }}
          style={{ backgroundPosition: `${x * MAP_CELL_DISPLAY_SIZE}px ${y * MAP_CELL_DISPLAY_SIZE}px`, visibility: isShown ? 'visible' : 'hidden' }}
        />
      </Box>
    </Box>
  )
}
