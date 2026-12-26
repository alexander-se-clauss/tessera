import { Box } from '@mui/material'
import { type KeyboardEvent, type MouseEvent as ReactMouseEvent, useEffect, useEffectEvent, useState } from 'react'
import type { Rect } from '../../model/itemActions'

type AreaOutlineProps = {
  label: string
  color: string
  isDashed?: boolean
  zoom: number
  area: Rect
  /** Makes the area movable and resizable. */
  onChange?: (area: Rect) => void
}

const ARROWS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const moved = (area: Rect, x: number, y: number): Rect => ({ ...area, x: area.x + x, y: area.y + y })
const resized = (area: Rect, x: number, y: number): Rect => ({ ...area, width: Math.max(1, area.width + x), height: Math.max(1, area.height + y) })

/** An area on the guide, in pixels of the image. */
export function AreaOutline({ label, color, isDashed, zoom, area, onChange }: AreaOutlineProps) {
  const [drag, setDrag] = useState<{ from: { x: number; y: number }; area: Rect; change: typeof moved } | null>(null)

  const handleMove = useEffectEvent((event: MouseEvent) => {
    if (!drag) return
    onChange?.(drag.change(drag.area, Math.round((event.clientX - drag.from.x) / zoom), Math.round((event.clientY - drag.from.y) / zoom)))
  })
  const isDragging = drag !== null
  useEffect(() => {
    if (!isDragging) return
    const onMove = (event: MouseEvent) => handleMove(event)
    const onUp = () => setDrag(null)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [isDragging])

  /** Keeps the guide from moving. */
  const start = (change: typeof moved) => (event: ReactMouseEvent) => {
    if (event.button !== 0) return
    event.stopPropagation()
    setDrag({ from: { x: event.clientX, y: event.clientY }, area, change })
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key]
    if (!arrow) return
    event.preventDefault()
    onChange?.((event.shiftKey ? resized : moved)(area, ...arrow))
  }

  return (
    <Box
      role={onChange ? 'button' : 'img'}
      aria-label={`${label}: ${area.width}×${area.height} px at ${area.x}, ${area.y}`}
      {...(onChange && { tabIndex: 0, onMouseDown: start(moved), onKeyDown: handleKeyDown })}
      sx={{
        position: 'absolute', border: `2px ${isDashed ? 'dashed' : 'solid'} ${color}`, background: `${color}1f`,
        ...(onChange ? { cursor: 'move', '&:focus-visible': { outline: '2px solid #5d9eff', outlineOffset: '2px' } } : { pointerEvents: 'none' }),
      }}
      style={{ left: area.x * zoom, top: area.y * zoom, width: area.width * zoom, height: area.height * zoom }}
    >
      {onChange && (
        <Box
          data-testid="resize-area"
          onMouseDown={start(resized)}
          sx={{ position: 'absolute', right: -6, bottom: -6, width: 12, height: 12, borderRadius: '3px', background: color, cursor: 'nwse-resize' }}
        />
      )}
    </Box>
  )
}
