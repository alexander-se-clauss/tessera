import type { SpriteFrame } from '../../types/sprite'
import { getSpriteFrameSourceRect } from '../../types/sprite'
import { drawSpriteFrame } from '../../utils/drawSpriteFrame'
import { fitScale } from '../../utils/frameGeometry'
import { Timeline } from '../inspector/Timeline'

const THUMB_SIZE = { width: 32, height: 32 }

type Props = {
  /** The shown frames, also the ones of a mirrored side. */
  frames: SpriteFrame[]
  currentFrameIndex: number
  baseFrameWidth: number
  baseFrameHeight: number
  imageEl: HTMLImageElement | null
  blockedColors: string[]
  playing: boolean
  onToggle: () => void
  onSetCurrentFrameIndex: (index: number) => void
  onAdd?: () => void
  onRemove?: () => void
}

export function FrameTimeline({ frames, currentFrameIndex, baseFrameWidth, baseFrameHeight, imageEl, blockedColors, playing, onToggle, onSetCurrentFrameIndex, onAdd, onRemove }: Props) {
  const drawThumb = (canvas: HTMLCanvasElement | null, frame: SpriteFrame) => {
    if (!canvas || !imageEl) return
    const source = getSpriteFrameSourceRect(frame, baseFrameWidth, baseFrameHeight)
    drawSpriteFrame(canvas, imageEl, source, blockedColors, fitScale(source, THUMB_SIZE), frame)
  }

  return (
    <Timeline
      subject="animation" itemName="frame" selectedIndex={currentFrameIndex}
      isPlaying={playing} onTogglePlay={onToggle} onSelect={onSetCurrentFrameIndex} onRemove={onRemove}
      onAdd={onAdd} addHint="Append a copy of the selected frame"
      items={frames.map((frame, index) => ({
        key: index,
        content: <canvas ref={(canvas) => drawThumb(canvas, frame)} style={{ display: 'block', imageRendering: 'pixelated' }} />,
      }))}
    />
  )
}
