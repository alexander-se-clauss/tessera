import { Box, IconButton, Typography } from '@mui/material'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import { useEffect, useMemo, useRef } from 'react'
import type { SpriteFrame, SpriteState } from '../types/sprite'
import { useAnimationPlayer } from '../hooks/useAnimationPlayer'
import { useLoadedImage } from '../hooks/useLoadedImage'
import { StatePreview } from './state-detail/StatePreview'
import { FrameTimeline } from './state-detail/FrameTimeline'
import { FrameSettings } from './state-detail/FrameSettings'
import { ColorRemoval } from './state-detail/ColorRemoval'

/** Fits into the area of `StatePreview`, inside its border. */
const PREVIEW_SIZE = { width: 240, height: 128 }

type StateDetailProps = {
  imageUrl: string
  baseFrameWidth: number
  baseFrameHeight: number
  activeState: SpriteState | null
  currentFrameIndex: number
  blockedColors: string[]
  onRemoveBlockedColor: (color: string) => void
  onRemoveFrame: (stateId: string, frameIndex: number) => void
  onUpdateFrame: (stateId: string, frameIndex: number, updates: Partial<SpriteFrame>) => void
  onCurrentFrameIndexChange?: (stateId: string, index: number) => void
}

export function StateDetail({
  imageUrl,
  baseFrameWidth,
  baseFrameHeight,
  activeState,
  currentFrameIndex,
  blockedColors,
  onRemoveBlockedColor,
  onRemoveFrame,
  onUpdateFrame,
  onCurrentFrameIndexChange,
}: StateDetailProps) {
  const imageEl = useLoadedImage(imageUrl)
  const options = useMemo(
    () => ({ baseFrameWidth, baseFrameHeight, displayScale: 2, previewSize: PREVIEW_SIZE, blockedColors }),
    [baseFrameWidth, baseFrameHeight, blockedColors],
  )
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)

  const { playing, setPlaying, currentIndex, setCurrentIndex } = useAnimationPlayer(
    activeState?.frames ?? [],
    imageEl,
    previewCanvasRef,
    options,
  )
  const canPlayAnimation = (activeState?.frames.length ?? 0) >= 2
  const selectedFrameIndex = activeState?.frames.length
    ? Math.min(currentFrameIndex, activeState.frames.length - 1)
    : 0

  useEffect(() => {
    if (!playing && currentIndex !== selectedFrameIndex) {
      setCurrentIndex(selectedFrameIndex)
    }
  }, [currentIndex, playing, selectedFrameIndex, setCurrentIndex])

  useEffect(() => {
    setPlaying(false)
  }, [activeState?.id, setPlaying])

  useEffect(() => {
    if (!canPlayAnimation) {
      setPlaying(false)
    }
  }, [canPlayAnimation, setPlaying])

  useEffect(() => {
    if (!activeState) {
      return
    }
    if (activeState.frames.length === 0) {
      setCurrentIndex(0)
      return
    }
    if (currentIndex >= activeState.frames.length) {
      setCurrentIndex(activeState.frames.length - 1)
    }
  }, [activeState, currentIndex, setCurrentIndex])

  if (!activeState) {
    return (
      <Box
        sx={{
          minHeight: 0,
          borderLeft: '1px solid rgba(255,255,255,0.06)',
        }}
      />
    )
  }

  const selectedFrame = activeState.frames[selectedFrameIndex] ?? null

  const playback = {
    playing,
    canPlayAnimation,
    onToggle: () => setPlaying(value => !value),
  }

  const handleSetCurrentFrameIndex = (index: number) => {
    setPlaying(false)
    setCurrentIndex(index)
    onCurrentFrameIndexChange?.(activeState.id, index)
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        overflowX: 'hidden',
        overflowY: 'auto',
        flexShrink: 0,
        borderLeft: '1px solid rgba(255,255,255,0.06)',
        pl: 2,
        pr: 2.5,
        py: 1.75,
        gap: 1.75,
      }}
    >
      <Box
        sx={{
          minHeight: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 0.5,
        }}
      >
        <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: '#c9d1d9', letterSpacing: '0.01em' }}>
          {activeState.name ?? '—'}
        </Typography>
        <IconButton size="small" sx={{ color: '#6a737d', '&:hover': { color: '#e6edf3', background: 'transparent' } }}>
          <MoreHorizIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>

      <StatePreview previewCanvasRef={previewCanvasRef} {...playback} />
      <FrameTimeline
        {...playback}
        frames={activeState.frames}
        currentFrameIndex={selectedFrameIndex}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        imageEl={imageEl}
        blockedColors={blockedColors}
        onSetCurrentFrameIndex={handleSetCurrentFrameIndex}
      />
      <FrameSettings
        selectedFrame={selectedFrame}
        onRemove={() => onRemoveFrame(activeState.id, selectedFrameIndex)}
        onUpdate={updates => onUpdateFrame(activeState.id, selectedFrameIndex, updates)}
      />
      <ColorRemoval blockedColors={blockedColors} onRemoveBlockedColor={onRemoveBlockedColor} />
    </Box>
  )
}
