import { Box } from '@mui/material'
import { useState } from 'react'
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
  onSetSelectionMode: (mode: SelectionMode) => void
  onAddFrame: (stateId: string, frame: SpriteFrame) => void
  onRemoveFrame: (stateId: string, frameIndex: number) => void
  onAddBlockedColor: (color: string) => void
}

export function FramePicker({
  imageUrl,
  baseFrameWidth,
  baseFrameHeight,
  imageNaturalWidth,
  imageNaturalHeight,
  states,
  activeStateId,
  selectionMode,
  blockedColors,
  onSetSelectionMode,
  onAddFrame,
  onRemoveFrame,
  onAddBlockedColor,
}: FramePickerProps) {
  const pickColor = useColorPicker(imageUrl, blockedColors, onAddBlockedColor)
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const [showGrid, setShowGrid] = useState(true)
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
    baseFrameWidth,
    baseFrameHeight,
    imageWidth: imageNaturalWidth,
    imageHeight: imageNaturalHeight,
    onFrameSelected: toggleFrame,
  })

  const getLocalPoint = (event: React.MouseEvent | React.WheelEvent) => {
    const point = clientToContentPoint(event.clientX, event.clientY)
    if (!point) return null
    const { x, y } = point
    if (x < 0 || y < 0 || x > imageNaturalWidth || y > imageNaturalHeight) {
      return null
    }
    return { x: Math.max(0, x), y: Math.max(0, y) }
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

  const handleMouseMove = (event: React.MouseEvent) => {
    if (movePan(event)) {
      return
    }

    const local = getLocalPoint(event)
    if (local) move(local)
  }

  const handleMouseUp = () => {
    stopPan()
    end()
  }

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
        px: 1.5,
        pt: 1.5,
      }}
    >
      <FramePickerToolbar
        selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode}
        showGrid={showGrid} onToggleGrid={() => setShowGrid(value => !value)}
        zoom={zoom} updateZoom={updateZoom} fitToView={fitToView}
      />

      <Box
        ref={sheetContainerRef}
        sx={sheetStyle(panning, selectionMode)}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={(event) => event.preventDefault()}
      >
        {showGrid && (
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
            states={states} activeStateId={activeStateId} onRemoveFrame={onRemoveFrame}
            baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
            dragRect={dragRect} free={selectionMode === 'free'}
            removable={selectionMode !== 'pan' && selectionMode !== 'eyedropper'}
          />
        </Box>
      </Box>

    </Box>
  )
}
