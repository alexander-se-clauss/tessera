import { Box } from '@mui/material'
import { useEffect, useEffectEvent, useState } from 'react'
import { useColorPicker } from '../hooks/useColorPicker'
import { framesMatch } from '../utils/frameGeometry'
import { FramePickerToolbar } from './FramePickerToolbar'
import { sheetStyle } from './framePickerStyles'
import { FrameGrid, FrameOverlays } from './FrameOverlays'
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
  onAddBlockedColor?: (color: string) => void
}

export function FramePicker({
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
}: FramePickerProps) {
  const selectionMode = chosenMode === 'eyedropper' && !onAddBlockedColor ? 'single' : chosenMode
  const pickColor = useColorPicker(imageUrl, blockedColors, (color) => onAddBlockedColor?.(color))
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const [isSnapping, setIsSnapping] = useState(true)
  const {
    viewportRef: sheetContainerRef,
    zoom,
    panX,
    panY,
    panning,
    fitToView,
    updateZoom,
    clientToContentPoint,
    startPan,
    movePan,
    stopPan,
  } = useCanvasViewport({ contentWidth: imageNaturalWidth, contentHeight: imageNaturalHeight })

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
    <Box
      sx={{
        minWidth: 0,
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 1.5,
        pt: 1,
      }}
    >
      <FramePickerToolbar
        selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} canRemoveColor={onAddBlockedColor !== undefined}
        isSnapping={isSnapping} onChangeSnapping={setIsSnapping}
        zoom={zoom} updateZoom={updateZoom} fitToView={fitToView}
      />

      <Box
        ref={sheetContainerRef}
        sx={sheetStyle(panning, selectionMode)}
        onMouseDown={handleMouseDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        {isSnapping && (
          <FrameGrid baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
            zoom={zoom} panX={panX} panY={panY} />
        )}
        <Box
          sx={{
            position: 'absolute',
            left: panX,
            top: panY,
            transform: `scale(${zoom})`,
            transformOrigin: '0 0',
            userSelect: 'none',
            zIndex: 0,
          }}
        >
          <img
            src={imageUrl}
            alt="sprite sheet"
            draggable={false}
            style={{ display: 'block', imageRendering: 'pixelated' }}
          />
        </Box>
        <Box
          sx={{
            position: 'absolute',
            left: panX,
            top: panY,
            transform: `scale(${zoom})`,
            transformOrigin: '0 0',
            userSelect: 'none',
            zIndex: 2,
          }}
        >
          <FrameOverlays
            zoom={zoom}
            states={states} activeStateId={activeStateId} onRemoveFrame={onRemoveFrame}
            baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
            dragRect={dragRect} isNumbered={isNumbered}
            removable={selectionMode !== 'pan' && selectionMode !== 'eyedropper'}
          />
        </Box>
      </Box>

    </Box>
  )
}
