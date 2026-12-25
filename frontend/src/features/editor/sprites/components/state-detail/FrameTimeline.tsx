import { Box, ButtonBase, IconButton, Typography } from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'
import type { SpriteFrame } from '../../types/sprite'
import { getSpriteFrameSourceRect } from '../../types/sprite'
import { drawSpriteFrame } from '../../utils/drawSpriteFrame'
import { fitScale } from '../../utils/frameGeometry'

const THUMB_SIZE = { width: 32, height: 32 }

/** "Timeline Frames" in design_system.md */
const timelineItemSx = {
  width: 48,
  height: 48,
  flexShrink: 0,
  borderRadius: '10px',
  background: 'rgba(255,255,255,0.035)',
  border: '1px solid rgba(255,255,255,0.06)',
}
const selectedFrameSx = {
  border: '2px solid #5d9eff',
  boxShadow: '0 0 0 3px rgba(93,158,255,0.14), 0 8px 20px rgba(0,0,0,0.28)',
  background: 'rgba(93,158,255,0.10)',
}

type TimelineFrameProps = {
  frame: SpriteFrame
  index: number
  currentFrameIndex: number
  baseFrameWidth: number
  baseFrameHeight: number
  imageEl: HTMLImageElement | null
  blockedColors: string[]
  onSetCurrentFrameIndex: (index: number) => void
}

function drawThumb(
  canvas: HTMLCanvasElement | null,
  image: HTMLImageElement | null,
  frame: SpriteFrame,
  baseFrameWidth: number,
  baseFrameHeight: number,
  blockedColors: string[] = [],
) {
  if (!canvas || !image) {
    return
  }

  const src = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
  drawSpriteFrame(canvas, image, src, blockedColors, fitScale(src, THUMB_SIZE))
}

function TimelineFrame({
  frame,
  index,
  currentFrameIndex,
  baseFrameWidth,
  baseFrameHeight,
  imageEl,
  blockedColors,
  onSetCurrentFrameIndex,
}: TimelineFrameProps) {
  const selected = currentFrameIndex === index

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
      <ButtonBase
        aria-label={`Frame ${index + 1}`}
        aria-pressed={selected}
        onClick={() => onSetCurrentFrameIndex(index)}
        sx={{
          ...timelineItemSx,
          overflow: 'hidden',
          imageRendering: 'pixelated',
          transition: 'all 120ms ease',
          '&:hover': { background: 'rgba(255,255,255,0.055)' },
          '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '1px' },
          ...(selected ? { ...selectedFrameSx, '&:hover': { background: 'rgba(93,158,255,0.14)' } } : {}),
        }}
      >
        <canvas
          ref={(element) => {
            if (element && imageEl) {
              drawThumb(element, imageEl, frame, baseFrameWidth, baseFrameHeight, blockedColors)
            }
          }}
          style={{ display: 'block', imageRendering: 'pixelated' }}
        />
      </ButtonBase>
      <Typography sx={{ fontSize: 12, lineHeight: 1.3, color: selected ? '#5d9eff' : '#6a737d' }}>
        {index + 1}
      </Typography>
    </Box>
  )
}

type Props = Omit<TimelineFrameProps, 'frame' | 'index'> & {
  frames: SpriteFrame[]
  playing: boolean
  canPlayAnimation: boolean
  onToggle: () => void
}

export function FrameTimeline({ frames, playing, canPlayAnimation, onToggle, ...frameProps }: Props) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 0.75 }}>
      <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.35 }}>
        Animation
      </Typography>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1,
          overflowX: 'auto',
          overflowY: 'hidden',
          // Space for the glow of the selected frame.
          px: 0.75,
          pt: 0.5,
          pb: 0,
          minHeight: 72,
          '&::-webkit-scrollbar': { height: 3 },
          '&::-webkit-scrollbar-thumb': {
            background: 'rgba(255,255,255,0.12)',
            borderRadius: 999,
          },
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(255,255,255,0.12) transparent',
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
          <IconButton
            size="small"
            aria-label={playing ? 'Pause animation' : 'Play animation'}
            onClick={onToggle}
            disabled={!canPlayAnimation}
            sx={{
              ...timelineItemSx,
              color: playing ? '#5d9eff' : '#8b949e',
              '&:hover': { background: 'rgba(255,255,255,0.07)', color: '#c9d1d9' },
              '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)', background: 'rgba(255,255,255,0.025)' },
            }}
          >
            {playing ? <PauseIcon sx={{ fontSize: 18 }} /> : <PlayArrowIcon sx={{ fontSize: 18 }} />}
          </IconButton>
          <Typography sx={{ fontSize: 12, lineHeight: 1.3, color: '#6a737d' }}>Play</Typography>
        </Box>

        {frames.map((frame, index) => (
          <TimelineFrame
            key={index}
            frame={frame}
            index={index}
            {...frameProps}
          />
        ))}
      </Box>
    </Box>
  )
}
