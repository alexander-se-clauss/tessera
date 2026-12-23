import { Box, IconButton, Typography } from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'
import type { SpriteFrame } from '../../types/sprite'
import { getSpriteFrameSourceRect } from '../../types/sprite'
import { drawSpriteFrame } from '../../utils/drawSpriteFrame'
import { fitScale } from '../../utils/frameGeometry'

const THUMB_SIZE = { width: 32, height: 32 }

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
      <Box
        onClick={() => onSetCurrentFrameIndex(index)}
        sx={{
          width: 44,
          height: 44,
          flexShrink: 0,
          border: selected ? '1px solid rgba(93,158,255,0.5)' : '1px solid rgba(255,255,255,0.06)',
          borderRadius: '4px',
          overflow: 'hidden',
          background: selected ? 'rgba(93,158,255,0.10)' : 'transparent',
          cursor: 'pointer',
          imageRendering: 'pixelated',
          display: 'grid',
          placeItems: 'center',
          transition: 'all 120ms ease',
          '&:hover': {
            background: selected ? 'rgba(93,158,255,0.14)' : 'rgba(255,255,255,0.05)',
          },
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
      </Box>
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
          px: 0.75,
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
            onClick={onToggle}
            disabled={!canPlayAnimation}
            sx={{
              width: 44,
              height: 44,
              borderRadius: '4px',
              bgcolor: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.06)',
              color: playing ? '#5d9eff' : '#8b949e',
              '&:hover': { bgcolor: 'rgba(255,255,255,0.07)', color: '#c9d1d9' },
              '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)', bgcolor: 'rgba(255,255,255,0.025)' },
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
