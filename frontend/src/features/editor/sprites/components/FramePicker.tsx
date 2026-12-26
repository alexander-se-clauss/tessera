import { EmptySurface } from '../../components/EmptySurface'
import { AssetCanvas } from '../../components/AssetCanvas'
import { ColorRemoval } from './ColorRemoval'
import { useEffect, useEffectEvent, useState } from 'react'
import { useColorPicker } from '../hooks/useColorPicker'
import { framesMatch } from '../utils/frameGeometry'
import { FramePickerToolbar } from './FramePickerToolbar'
import { FrameOverlays } from './FrameOverlays'
import type { SpriteFrame, SpriteState } from '../types/sprite'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { useFrameSelection } from '../hooks/useFrameSelection'
import { useCanvasViewport } from '../../hooks/useCanvasViewport'

type FramePickerProps = {
  imageUrl: string
  baseFrameWidth: number
  baseFrameHeight: number
  imageNaturalWidth: number
  imageNaturalHeight: number
  states: SpriteState[]
  activeStateId: string
  selectionMode: SelectionMode
  blockedColors: string[]
  /** Shows the number of each frame on the sheet. */
  isNumbered?: boolean
  onSetSelectionMode: (mode: SelectionMode) => void
  onAddFrame: (stateId: string, frame: SpriteFrame) => void
  onRemoveFrame: (stateId: string, frameIndex: number) => void
  /** Without it, colors of the image cannot be removed. */
  onRemoveBlockedColor?: (color: string) => void
  onAddBlockedColor?: (color: string) => void
}

export function FramePicker(props: FramePickerProps) {
  if (!props.imageUrl) return <EmptySurface message="Upload a PNG to start. Each frame is 16 × 16 pixels." />
  return <SheetPicker {...props} />
}

function SheetPicker({
  imageUrl,
  baseFrameWidth,
  baseFrameHeight,
  imageNaturalWidth,
  imageNaturalHeight,
  states,
  activeStateId,
  selectionMode: chosenMode,
  blockedColors,
  isNumbered = true,
  onSetSelectionMode,
  onAddFrame,
  onRemoveFrame,
  onAddBlockedColor,
  onRemoveBlockedColor,
}: FramePickerProps) {
  const selectionMode = chosenMode === 'eyedropper' && !onAddBlockedColor ? 'single' : chosenMode
  const pickColor = useColorPicker(imageUrl, blockedColors, (color) => onAddBlockedColor?.(color))
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const [isSnapping, setIsSnapping] = useState(true)
  const viewport = useCanvasViewport({ contentWidth: imageNaturalWidth, contentHeight: imageNaturalHeight })
  const { zoom, panning, clientToContentPoint, startPan, movePan, stopPan } = viewport

  const toggleFrame = (frame: SpriteFrame) => {
    if (!activeState) return

    const existingIndex = activeState.frames.findIndex((existing) => framesMatch(existing, frame))
    if (existingIndex !== -1) {
      onRemoveFrame(activeState.id, existingIndex)
      return
    }

    onAddFrame(activeState.id, frame)
  }

  const { start, move, end, dragRect } = useFrameSelection({
    mode: selectionMode,
    isSnapping,
    baseFrameWidth,
    baseFrameHeight,
    imageWidth: imageNaturalWidth,
    imageHeight: imageNaturalHeight,
    onFrameSelected: toggleFrame,
  })

  /** The position on the image, or null beside it. */
  const getLocalPoint = (event: React.MouseEvent) => {
    const point = clientToContentPoint(event.clientX, event.clientY)
    const isInside = point && point.x >= 0 && point.y >= 0 && point.x <= imageNaturalWidth && point.y <= imageNaturalHeight
    return isInside ? point : null
  }

  const handleMouseDown = (event: React.MouseEvent) => {
    if (selectionMode === 'pan' || event.button === 2) {
      startPan(event)
      return
    }

    if (selectionMode === 'eyedropper') {
      const local = getLocalPoint(event)
      if (local) pickColor(local)
      return
    }

    const local = getLocalPoint(event)
    if (local) start(local)
  }

  const handleMouseMove = useEffectEvent((event: MouseEvent) => {
    if (movePan(event)) return

    const point = clientToContentPoint(event.clientX, event.clientY)
    if (!point) return
    move({
      x: Math.max(0, Math.min(imageNaturalWidth, point.x)),
      y: Math.max(0, Math.min(imageNaturalHeight, point.y)),
    })
  })

  const handleMouseUp = useEffectEvent(() => {
    stopPan()
    end()
  })

  // The button can be released anywhere, also over a frame or outside of the sheet.
  const isDragging = panning || dragRect !== null
  useEffect(() => {
    if (!isDragging) return
    const onMove = (event: MouseEvent) => handleMouseMove(event)
    const onUp = () => handleMouseUp()
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [isDragging])

  return (
    <AssetCanvas
      viewport={viewport} imageUrl={imageUrl} alt="sprite sheet" imageWidth={imageNaturalWidth} imageHeight={imageNaturalHeight}
      gridW={baseFrameWidth} gridH={baseFrameHeight} gridId="frame-grid" isSnapping={isSnapping} onChangeSnapping={setIsSnapping}
      panMode={selectionMode === 'pan'} onPan={() => onSetSelectionMode('pan')}
      cursor={panning ? 'grabbing' : selectionMode === 'pan' ? 'grab' : selectionMode === 'eyedropper' ? 'copy' : 'crosshair'}
      onViewportDown={handleMouseDown}
      tools={<FramePickerToolbar selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} canRemoveColor={!!onAddBlockedColor} />}
      footer={onRemoveBlockedColor && <ColorRemoval blockedColors={blockedColors} onRemoveBlockedColor={onRemoveBlockedColor} />}
    >
      <FrameOverlays
        zoom={zoom} states={states} activeStateId={activeStateId} onRemoveFrame={onRemoveFrame}
        baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
        dragRect={dragRect} isNumbered={isNumbered}
        removable={selectionMode !== 'pan' && selectionMode !== 'eyedropper'}
      />
    </AssetCanvas>
  )
}
