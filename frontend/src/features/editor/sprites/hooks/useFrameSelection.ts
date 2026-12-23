import { useState } from 'react'
import { clampSingleRect, makeDragRect, makeFrame, type Point } from '../utils/frameGeometry'
import type { SpriteFrame } from '../types/sprite'

export type SelectionMode = 'pan' | 'single' | 'drag' | 'free' | 'eyedropper'

type UseFrameSelectionArgs = {
  mode: SelectionMode
  baseFrameWidth: number
  baseFrameHeight: number
  imageWidth: number
  imageHeight: number
  onFrameSelected: (frame: SpriteFrame) => void
}

export function useFrameSelection({
  mode,
  baseFrameWidth,
  baseFrameHeight,
  imageWidth,
  imageHeight,
  onFrameSelected,
}: UseFrameSelectionArgs) {
  const [selectionStart, setSelectionStart] = useState<Point | null>(null)
  const [selectionCurrent, setSelectionCurrent] = useState<Point | null>(null)

  const start = (point: Point) => {
    if (mode === 'single' || mode === 'drag' || mode === 'free') {
      setSelectionStart(point)
      setSelectionCurrent(point)
      return
    }
  }

  const move = (point: Point) => {
    if (selectionStart && (mode === 'single' || mode === 'drag' || mode === 'free')) {
      setSelectionCurrent(point)
    }
  }

  let dragRect = null
  if (selectionStart && selectionCurrent) {
    if (mode === 'single') {
      dragRect = clampSingleRect(selectionCurrent, imageWidth, imageHeight, baseFrameWidth, baseFrameHeight)
    } else if (mode === 'drag' || mode === 'free') {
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
