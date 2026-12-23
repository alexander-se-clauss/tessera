import { Box } from '@mui/material'
import { useMemo } from 'react'
import { getSpriteFrameSourceRect, TAG_COLORS, type SpriteFrame, type SpriteState } from '../types/sprite'
import type { FrameRect } from '../utils/frameGeometry'

type Props = {
  states: SpriteState[]
  activeStateId: string
  baseFrameWidth: number
  baseFrameHeight: number
  onRemoveFrame: (stateId: string, index: number) => void
  dragRect: FrameRect | null
  free: boolean
  /** Whether a click removes a frame. Otherwise the sheet below handles the mouse. */
  removable: boolean
}

function getDisplayRect(frame: SpriteFrame, baseFrameWidth: number, baseFrameHeight: number) {
  const src = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
  return { x: src.x, y: src.y, w: src.width, h: src.height, free: frame.pixelX != null }
}

export function FrameOverlays({
  states, activeStateId, baseFrameWidth, baseFrameHeight, onRemoveFrame, dragRect, free, removable,
}: Props) {
  const allFrameOverlays = useMemo(
    () =>
      states.flatMap((state) =>
        state.frames.map((frame, index) => {
          const rect = getDisplayRect(frame, baseFrameWidth, baseFrameHeight)
          const color = TAG_COLORS[state.tag]
          const active = state.id === activeStateId
          return (
            <Box
              key={`${state.id}-${index}`}
              onMouseDown={removable ? (event) => event.stopPropagation() : undefined}
              onMouseUp={removable ? (event) => event.stopPropagation() : undefined}
              onClick={removable && active ? () => onRemoveFrame(state.id, index) : undefined}
              sx={{
                position: 'absolute',
                left: rect.x,
                top: rect.y,
                width: rect.w,
                height: rect.h,
                background: `${color}${active ? '73' : '33'}`,
                border: `1px solid ${color}${active ? 'cc' : '66'}`,
                pointerEvents: active ? 'auto' : 'none',
                cursor: removable ? 'pointer' : 'inherit',
                transition: 'background 120ms',
                '&:hover': removable ? { background: `${color}99` } : {},
              }}
            >
              <Box
                sx={{
                  position: 'absolute',
                  top: 1,
                  left: 1,
                  background: color,
                  color: '#fff',
                  fontSize: 9,
                  fontWeight: 700,
                  lineHeight: 1,
                  padding: '1px 3px',
                  borderRadius: '2px',
                  fontFamily: 'inherit',
                }}
              >
                {index + 1}
              </Box>
            </Box>
          )
        }),
      ),
    [activeStateId, baseFrameHeight, baseFrameWidth, onRemoveFrame, removable, states],
  )

  return (
    <>
      {allFrameOverlays}
      {dragRect && (
        <Box
          sx={{
            position: 'absolute',
            left: dragRect.x,
            top: dragRect.y,
            width: dragRect.w,
            height: dragRect.h,
            border: free ? '2px dashed #e8a832' : '2px solid #388bfd',
            background: free ? 'rgba(232,168,50,0.12)' : 'rgba(56,139,253,0.15)',
            pointerEvents: 'none',
          }}
        />
      )}
    </>
  )
}

type GridProps = {
  baseFrameWidth: number
  baseFrameHeight: number
  zoom: number
  panX: number
  panY: number
}

export function FrameGrid({ baseFrameWidth, baseFrameHeight, zoom, panX, panY }: GridProps) {
  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        zIndex: 1,
        pointerEvents: 'none',
        backgroundImage: `
          repeating-linear-gradient(to right, rgba(93,158,255,0.3) 0 1px, transparent 1px 100%),
          repeating-linear-gradient(to bottom, rgba(93,158,255,0.3) 0 1px, transparent 1px 100%)
        `,
        backgroundSize: `${baseFrameWidth * zoom}px ${baseFrameHeight * zoom}px`,
        backgroundPosition: `${panX}px ${panY}px`,
      }}
    />
  )
}
