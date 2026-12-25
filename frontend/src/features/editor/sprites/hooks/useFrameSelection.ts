import { useState } from 'react'
import { clampSingleRect, gridCellRect, makeDragRect, makeFrame, type Point } from '../utils/frameGeometry'
import type { SpriteFrame } from '../types/sprite'

export type SelectionMode = 'pan' | 'single' | 'drag' | 'eyedropper'

type UseFrameSelectionArgs = {
  mode: SelectionMode
  /** A single frame is the grid cell below the pointer, instead of starting at the pixel. */
  isSnapping: boolean
  baseFrameWidth: number
  baseFrameHeight: number
  imageWidth: number
  imageHeight: number
  onFrameSelected: (frame: SpriteFrame) => void
}

export function useFrameSelection({
  mode,
  isSnapping,
  baseFrameWidth,
  baseFrameHeight,
  imageWidth,
  imageHeight,
  onFrameSelected,
}: UseFrameSelectionArgs) {
  const [selectionStart, setSelectionStart] = useState<Point | null>(null)
  const [selectionCurrent, setSelectionCurrent] = useState<Point | null>(null)

  const start = (point: Point) => {
    if (mode === 'single' || mode === 'drag') {
      setSelectionStart(point)
      setSelectionCurrent(point)
      return
    }
  }

  const move = (point: Point) => {
    if (selectionStart && (mode === 'single' || mode === 'drag')) {
      setSelectionCurrent(point)
    }
  }

  let dragRect = null
  if (selectionStart && selectionCurrent) {
    if (mode === 'single') {
      const singleRect = isSnapping ? gridCellRect : clampSingleRect
      dragRect = singleRect(selectionCurrent, imageWidth, imageHeight, baseFrameWidth, baseFrameHeight)
    } else if (mode === 'drag') {
      dragRect = makeDragRect(selectionStart, selectionCurrent, imageWidth, imageHeight)
    }
  }

  const end = () => {
    if (dragRect) onFrameSelected(makeFrame(dragRect))
    setSelectionStart(null)
    setSelectionCurrent(null)
  }

  return { start, move, end, dragRect }
}
