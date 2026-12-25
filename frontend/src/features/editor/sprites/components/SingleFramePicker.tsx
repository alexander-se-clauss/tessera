import { Typography } from '@mui/material'
import { useMemo } from 'react'
import { useLoadedImage } from '../hooks/useLoadedImage'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../types/sprite'
import { FramePicker } from './FramePicker'

const PICKED = 'picked'

type SingleFramePickerProps = Omit<Parameters<typeof FramePicker>[0], 'states' | 'activeStateId' | 'isNumbered' | 'onAddFrame' | 'onRemoveFrame'> & {
  frame: SpriteFrame | null
  onPick: (frame: SpriteFrame) => void
  onClear: () => void
}

/** The frame picker for one frame: another one replaces it, and a click on it removes it. */
export function SingleFramePicker({ frame, onPick, onClear, ...props }: SingleFramePickerProps) {
  const states = useMemo<SpriteState[]>(() => [{ id: PICKED, name: '', tag: 'custom', frames: frame ? [frame] : [] }], [frame])
  return <FramePicker {...props} isNumbered={false} states={states} activeStateId={PICKED} onAddFrame={(_id, picked) => onPick(picked)} onRemoveFrame={onClear} />
}

type SpriteFramePickerProps = Pick<SingleFramePickerProps, 'frame' | 'onPick' | 'onClear' | 'selectionMode' | 'onSetSelectionMode'> & { sprite: SpriteDefinition | undefined }

/** Picks a frame from the sheet of a sprite. */
export function SpriteFramePicker({ sprite, ...props }: SpriteFramePickerProps) {
  const image = useLoadedImage(sprite?.imageUrl ?? '')
  if (!sprite) {
    return <Typography sx={{ p: 4, fontSize: 13, textAlign: 'center', color: 'text.secondary' }}>This sprite was deleted. Choose another sheet.</Typography>
  }
  return (
    <SingleFramePicker
      {...props} imageUrl={sprite.imageUrl} imageNaturalWidth={image?.naturalWidth ?? 0} imageNaturalHeight={image?.naturalHeight ?? 0}
      baseFrameWidth={sprite.baseFrameWidth} baseFrameHeight={sprite.baseFrameHeight} blockedColors={sprite.blockedColors}
    />
  )
}
