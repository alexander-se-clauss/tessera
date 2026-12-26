import AddIcon from '@mui/icons-material/Add'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import RemoveIcon from '@mui/icons-material/Remove'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import { type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { useCanvasViewport } from '../../../hooks/useCanvasViewport'
import { getSpriteFrameSourceRect } from '../../../model/sprite'
import type { ResolvedVisualStep } from '../../../model/spriteActions'
import { sectionLabelSx } from './actionStyles'
import { StepCanvas, type StepScene } from './StepCanvas'

const GUIDE_HEIGHT = 208
const LINE = 'rgba(93,158,255,0.28)'

type Point = { x: number; y: number }

type ActionGuideProps = StepScene & {
  step: ResolvedVisualStep | null
  /** Reports the new offset while the held art is dragged. Without it, the art cannot be moved. */
  onMoveArt?: (offset: Point) => void
  height?: number
  compact?: boolean
  /** Drawn above the step. Its origin is the upper left corner of the middle frame. */
  renderOverlay?: (zoom: number) => ReactNode
}

/** Shows a step on 3×3 base frames. The actor stands in the middle one. */
export function ActionGuide({ step, onMoveArt, height: viewHeight = GUIDE_HEIGHT, compact = false, renderOverlay, ...scene }: ActionGuideProps) {
  const { width, height } = scene.baseFrame
  const { viewportRef, zoom, panX, panY, panning, fitToView, updateZoom, clientToContentPoint, startPan, movePan, stopPan } = useCanvasViewport({
    contentWidth: width * 3, contentHeight: height * 3, maxZoom: 24, zoomStep: 1, fitScale: 1,
  })
  /** Distance from the pointer to the corner of the dragged art. */
  const [grip, setGrip] = useState<Point | null>(null)

  /** Relative to the upper left corner of the middle frame. */
  const pointAt = (event: { clientX: number; clientY: number }) => {
    const point = clientToContentPoint(event.clientX, event.clientY)
    return point && { x: point.x - width, y: point.y - height }
  }

  const handleMouseDown = (event: ReactMouseEvent) => {
    const point = pointAt(event)
    const held = step?.held
    if (event.button === 0 && point && held && onMoveArt) {
      const art = getSpriteFrameSourceRect(held.frame, width, height)
      if (point.x >= held.x && point.x < held.x + art.width && point.y >= held.y && point.y < held.y + art.height) {
        event.preventDefault()
        setGrip({ x: point.x - held.x, y: point.y - held.y })
        return
      }
    }
    startPan(event)
  }

  const handleMove = useEffectEvent((event: MouseEvent) => {
    if (movePan(event)) return
    const point = pointAt(event)
    if (point && grip) onMoveArt?.({ x: Math.round(point.x - grip.x), y: Math.round(point.y - grip.y) })
  })
  const handleUp = useEffectEvent(() => {
    stopPan()
    setGrip(null)
  })

  const isDragging = panning || grip !== null
  useEffect(() => {
    if (!isDragging) return
    const onMove = (event: MouseEvent) => handleMove(event)
    const onUp = () => handleUp()
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [isDragging])

  const frame = { width: width * zoom, height: height * zoom }
  const buttons = [
    ['Zoom out guide', <RemoveIcon key="out" sx={{ fontSize: 16 }} />, () => updateZoom(zoom - 1)],
    ['Zoom in guide', <AddIcon key="in" sx={{ fontSize: 16 }} />, () => updateZoom(zoom + 1)],
    ['Fit guide to view', <FitScreenIcon key="fit" sx={{ fontSize: 16 }} />, fitToView],
  ] as const

  return (
    <Box sx={{ display: 'flex', flexDirection: compact ? 'row-reverse' : 'column', gap: 0.5, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', flexDirection: compact ? 'column' : 'row', alignItems: 'center', justifyContent: 'space-evenly' }}>
        {!compact && <Typography sx={{ ...sectionLabelSx, flex: 1 }}>Guide</Typography>}
        {buttons.map(([label, icon, onClick]) => (
          <Tooltip key={label} title={label}>
            <IconButton size="small" aria-label={label} onClick={onClick} sx={{ p: 0.5, color: '#8b949e', '&:hover': { color: '#e6edf3' } }}>{icon}</IconButton>
          </Tooltip>
        ))}
      </Box>
      <Box
        ref={viewportRef}
        data-testid="action-guide"
        onMouseDown={handleMouseDown}
        onContextMenu={(event) => event.preventDefault()}
        sx={{
          position: 'relative', flex: compact ? 1 : undefined, height: viewHeight, overflow: 'hidden', userSelect: 'none', borderRadius: '8px', background: '#080c12',
          cursor: isDragging ? 'grabbing' : 'grab',
        }}
      >
        <Box sx={{ position: 'absolute', left: panX, top: panY }}>
          <StepCanvas {...scene} step={step} scale={zoom} label="Step on the guide" />
          <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {[0, 1, 2, 3].map((line) => (
              <Box key={line}>
                <Box sx={{ position: 'absolute', left: line * frame.width, top: 0, bottom: 0, width: '1px', background: LINE }} />
                <Box sx={{ position: 'absolute', top: line * frame.height, left: 0, right: 0, height: '1px', background: LINE }} />
              </Box>
            ))}
            <Box sx={{ position: 'absolute', left: frame.width, top: frame.height, width: frame.width + 1, height: frame.height + 1, border: '1px solid #5d9eff' }} />
          </Box>
          {renderOverlay && <Box sx={{ position: 'absolute', left: frame.width, top: frame.height }}>{renderOverlay(zoom)}</Box>}
        </Box>
      </Box>
    </Box>
  )
}
