import DeleteIcon from '@mui/icons-material/Delete'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import { useEffect, useMemo, useRef } from 'react'
import { placeFrame } from '../../model/spriteAnimation'
import { isComposed, stateSpriteIds } from '../../model/spriteParts'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../types/sprite'
import { useActorImages } from '../hooks/useActorImages'
import type { PartSelection } from '../hooks/usePartSelection'
import { LayerTabs } from './inspector/LayerTabs'
import { DurationRow } from './inspector/DurationRow'
import { PartProblem, PartSettings, PartSheet } from './inspector/PartSettings'
import { useAnimationPlayer } from '../hooks/useAnimationPlayer'
import { settingLabelSx } from './action/actionStyles'
import { useLoadedImage } from '../hooks/useLoadedImage'
import { StatePreview } from './state-detail/StatePreview'
import { FrameTimeline } from './state-detail/FrameTimeline'
import { FrameSettings } from './state-detail/FrameSettings'
import { animationInspectorSx, inspectorHeaderSx, PREVIEW_HEIGHT } from './inspector/inspectorStyles'

const PREVIEW_SIZE = { width: 240, height: PREVIEW_HEIGHT }

const LAYERS = [['frame', 'Frame'], ['parts', 'Parts']] as const

type StateDetailProps = {
  /** The directions of the state. */
  renameControl?: React.ReactNode
  children?: React.ReactNode
  /** Deletes the shown direction. */
  onDeleteDirection?: () => void
  imageUrl: string
  baseFrameWidth: number
  baseFrameHeight: number
  activeState: SpriteState | null
  /** What the state shows. A mirrored one has no frames of its own. */
  frames: SpriteFrame[]
  /** The controls to mirror the other side. */
  mirrorControls?: React.ReactNode
  currentFrameIndex: number
  blockedColors: string[]
  /** The other sprites of the project, from which parts can be cut. */
  heldSprites: SpriteDefinition[]
  /** Whether the parts of the selected frame are edited instead of the frame itself. */
  isEditingParts: boolean
  onEditParts: (isEditingParts: boolean) => void
  partSelection: PartSelection
  onAddFrame: (stateId: string, frame: SpriteFrame) => void
  onRemoveFrame: (stateId: string, frameIndex: number) => void
  onUpdateFrame: (stateId: string, frameIndex: number, updates: Partial<SpriteFrame>) => void
  onCurrentFrameIndexChange?: (stateId: string, index: number) => void
}

export function StateDetail({
  renameControl,
  children,
  onDeleteDirection,
  imageUrl,
  baseFrameWidth,
  baseFrameHeight,
  activeState,
  frames,
  mirrorControls,
  currentFrameIndex,
  blockedColors,
  heldSprites,
  isEditingParts,
  onEditParts,
  partSelection,
  onAddFrame,
  onRemoveFrame,
  onUpdateFrame,
  onCurrentFrameIndexChange,
}: StateDetailProps) {
  const imageEl = useLoadedImage(imageUrl)
  const partSpriteIds = useMemo(() => stateSpriteIds([{ frames }]), [frames])
  const images = useActorImages(imageUrl, blockedColors, partSpriteIds, heldSprites)
  const baseFrame = useMemo(() => ({ width: baseFrameWidth, height: baseFrameHeight }), [baseFrameHeight, baseFrameWidth])
  const options = useMemo(() => ({
    baseFrameWidth, baseFrameHeight, displayScale: 2, previewSize: PREVIEW_SIZE, blockedColors,
    ...(frames.some(isComposed) && { composed: { images, frames: frames.map((frame) => placeFrame(frame, { mirrorX: false }, baseFrame)) } }),
  }), [baseFrame, baseFrameWidth, baseFrameHeight, blockedColors, frames, images])
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)

  const { playing, setPlaying, currentIndex, setCurrentIndex } = useAnimationPlayer(
    frames,
    imageEl,
    previewCanvasRef,
    options,
  )
  const canPlayAnimation = frames.length >= 2
  const selectedFrameIndex = Math.max(0, Math.min(currentFrameIndex, frames.length - 1))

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
    if (currentIndex >= frames.length) setCurrentIndex(Math.max(0, frames.length - 1))
  }, [currentIndex, frames.length, setCurrentIndex])

  if (!activeState) return <Box />

  /** Only own frames can be changed. */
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
    <Box component="aside" aria-label="State inspector" sx={animationInspectorSx}>
      <Box sx={inspectorHeaderSx}>
        <Typography noWrap title={activeState.name} sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, color: '#c9d1d9', letterSpacing: '0.01em' }}>
          {activeState.name ?? '—'}
        </Typography>
        {renameControl}
        {onDeleteDirection && (
          <Tooltip title={`Delete state ${activeState.name}`}>
            <IconButton size="small" onClick={onDeleteDirection} sx={{ color: 'text.secondary', '&:hover': { color: 'error.light' } }}>
              <DeleteIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {/* Keeps the place of the directions, so that the preview does not move. */}
      {children ?? <Box sx={{ ...settingLabelSx, display: 'flex', alignItems: 'center', height: 32 }}>No directions</Box>}
      <StatePreview previewCanvasRef={previewCanvasRef} {...playback} />
      <FrameTimeline
        playing={playing}
        onToggle={playback.onToggle}
        onAdd={selectedFrame ? () => {
          setPlaying(false)
          onAddFrame(activeState.id, selectedFrame)
        } : undefined}
        onRemove={selectedFrame ? () => onRemoveFrame(activeState.id, selectedFrameIndex) : undefined}
        frames={frames}
        currentFrameIndex={selectedFrameIndex}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        imageEl={imageEl}
        blockedColors={blockedColors}
        images={images}
        onSetCurrentFrameIndex={handleSetCurrentFrameIndex}
      />
      {selectedFrame && (
        <DurationRow
          key={`${activeState.id}-${selectedFrameIndex}`} label="Duration" value={selectedFrame.duration} max={9999}
          onChange={(duration) => onUpdateFrame(activeState.id, selectedFrameIndex, { duration })}
        />
      )}
      {selectedFrame && (
        <LayerTabs value={isEditingParts ? 'parts' : 'frame'} layers={LAYERS} onChange={(layer) => onEditParts(layer === 'parts')}>
          {isEditingParts ? (
            <>
              <PartSheet name="Part" selection={partSelection} sprites={heldSprites} />
              <PartSettings
                key={`${activeState.id} ${selectedFrameIndex} ${partSelection.index}`}
                name="Part" parts={selectedFrame.parts ?? []} selection={partSelection} images={images} sprites={heldSprites} baseFrame={baseFrame}
                onChange={(parts) => onUpdateFrame(activeState.id, selectedFrameIndex, { parts: parts.length > 0 ? parts : undefined })}
              />
            </>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <FrameSettings
                key={`${activeState.id}-${selectedFrameIndex}`}
                frame={selectedFrame}
                onUpdate={updates => onUpdateFrame(activeState.id, selectedFrameIndex, updates)}
              />
              <PartProblem parts={selectedFrame.parts ?? []} images={images} sprites={heldSprites} baseFrame={baseFrame} />
            </Box>
          )}
        </LayerTabs>
      )}
      {mirrorControls}
    </Box>
  )
}
