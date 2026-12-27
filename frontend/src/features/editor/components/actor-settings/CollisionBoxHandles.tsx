import { Box } from '@mui/material'
import { type MouseEvent as ReactMouseEvent, useEffect, useEffectEvent, useState } from 'react'
import { type CollisionArea, type Handle, resizeCollisionBox } from './actorForm'
import { boxColors } from './boxColors'

const EDGES = [-1, 0, 1] as const
const HANDLES: Handle[] = EDGES.flatMap((y) => EDGES.map((x) => ({ x, y }))).filter(({ x, y }) => x !== 0 || y !== 0)
const SIZE = 10

const nameOf = ({ x, y }: Handle) => [['top', '', 'bottom'][y + 1], ['left', '', 'right'][x + 1]].filter(Boolean).join('-')
const cursorOf = ({ x, y }: Handle) => (y === 0 ? 'ew-resize' : x === 0 ? 'ns-resize' : x === y ? 'nwse-resize' : 'nesw-resize')

type CollisionBoxHandlesProps = {
  box: CollisionArea
  /** Size of a pixel of the sprite on the screen. */
  scale: number
  /** The color of the box. */
  color?: string
  onChange: (box: CollisionArea) => void
}

/** Resizes the box around it with the mouse. The number fields do the same with the keyboard. */
export function CollisionBoxHandles({ box, scale, color = boxColors.collisionBox, onChange }: CollisionBoxHandlesProps) {
  const [drag, setDrag] = useState<{ x: number; y: number; box: CollisionArea; handle: Handle } | null>(null)

  const handleMove = useEffectEvent((event: MouseEvent) => {
    if (drag) onChange(resizeCollisionBox(drag.box, drag.handle, (event.clientX - drag.x) / scale, (event.clientY - drag.y) / scale))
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

  const start = (handle: Handle) => (event: ReactMouseEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    setDrag({ x: event.clientX, y: event.clientY, box, handle })
  }

  return HANDLES.map((handle) => (
    <Box
      key={nameOf(handle)} aria-hidden data-testid={`resize-${nameOf(handle)}`} onMouseDown={start(handle)}
      sx={{
        position: 'absolute', width: SIZE, height: SIZE, transform: 'translate(-50%, -50%)',
        left: `${(handle.x + 1) * 50}%`, top: `${(handle.y + 1) * 50}%`,
        borderRadius: '2px', background: '#eef4ff', border: `2px solid ${color}`, boxSizing: 'border-box', cursor: cursorOf(handle),
      }}
    />
  ))
}
