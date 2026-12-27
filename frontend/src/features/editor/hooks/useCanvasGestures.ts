import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { DrawMode, SelectedArea, SelectedCell } from '../model/types'

type UseCanvasGesturesParams = {
  drawMode: DrawMode
  /** The select tool pressed a cell. */
  onSelectCell: (cell: SelectedCell) => void
  /** The select tool entered a cell with the button pressed. */
  onDragCell: (cell: SelectedCell) => void
  /**
   * The brush entered a cell. `from` is the last painted cell of the stroke, or the cell itself.
   * Returns whether it painted, because the next line starts at the last painted cell.
   */
  onBrushCell: (cell: SelectedCell, from: SelectedCell) => boolean
  onAreaStart: (cell: SelectedCell) => void
  /** The button was released, also outside the map. Returns whether the area stays selected. */
  onAreaEnd: (area: SelectedArea) => boolean
}

/** Turns the mouse events of the map into brush strokes and dragged areas. Knows nothing about the map itself. */
export function useCanvasGestures({ drawMode, onSelectCell, onDragCell, onBrushCell, onAreaStart, onAreaEnd }: UseCanvasGesturesParams) {
  const [selectedArea, setSelectedArea] = useState<SelectedArea | null>(null)
  const [isAreaDragging, setIsAreaDragging] = useState(false)
  /** The dragged area, also between an event and the next render. */
  const dragAreaRef = useRef<SelectedArea | null>(null)
  /** Whether the brush or the select tool is pressed. */
  const isPressedRef = useRef(false)
  const lastPaintedCellRef = useRef<SelectedCell | null>(null)

  /** Drops the selected area and cancels a running drag of one. */
  const resetArea = useCallback(() => {
    setSelectedArea(null)
    setIsAreaDragging(false)
    dragAreaRef.current = null
  }, [])

  const finishArea = useEffectEvent(() => {
    const area = dragAreaRef.current
    if (!area || !onAreaEnd(area)) setSelectedArea(null)
    dragAreaRef.current = null
    setIsAreaDragging(false)
  })

  useEffect(() => {
    if (!isAreaDragging) return

    const previousUserSelect = document.body.style.userSelect
    const previousWebkitUserSelect = document.body.style.webkitUserSelect
    document.body.style.userSelect = 'none'
    document.body.style.webkitUserSelect = 'none'

    const handlePointerUp = () => finishArea()
    window.addEventListener('mouseup', handlePointerUp)
    return () => {
      document.body.style.userSelect = previousUserSelect
      document.body.style.webkitUserSelect = previousWebkitUserSelect
      window.removeEventListener('mouseup', handlePointerUp)
    }
  }, [isAreaDragging])

  const brush = (cell: SelectedCell) => {
    if (onBrushCell(cell, lastPaintedCellRef.current ?? cell)) lastPaintedCellRef.current = cell
  }

  const holdUntilRelease = () => {
    isPressedRef.current = true
    window.addEventListener('mouseup', () => { isPressedRef.current = false }, { once: true })
  }

  const startStroke = (cell: SelectedCell) => {
    holdUntilRelease()
    lastPaintedCellRef.current = null
    brush(cell)
  }

  const startArea = (cell: SelectedCell) => {
    onAreaStart(cell)
    const area = { start: cell, end: cell }
    setSelectedArea(area)
    setIsAreaDragging(true)
    dragAreaRef.current = area
  }

  const extendArea = (end: SelectedCell) => {
    if ((drawMode !== 'area' && drawMode !== 'erase') || !isAreaDragging) return
    setSelectedArea((current) => (current ? { ...current, end } : current))
    if (dragAreaRef.current) dragAreaRef.current = { ...dragAreaRef.current, end }
  }

  const handleCellDown = (x: number, y: number) => {
    const cell = { x, y }
    if (drawMode === 'select') {
      holdUntilRelease()
      onSelectCell(cell)
    } else if (drawMode === 'single') startStroke(cell)
    else startArea(cell)
  }

  const handleCellHover = (x: number, y: number) => {
    if (drawMode === 'single' && isPressedRef.current) brush({ x, y })
    else if (drawMode === 'select' && isPressedRef.current) onDragCell({ x, y })
    else extendArea({ x, y })
  }

  /** A click with the keyboard. The rectangle has the size of the cell. */
  const handleCellUse = (x: number, y: number) => {
    const cell = { x, y }
    if (drawMode === 'select') onSelectCell(cell)
    else if (drawMode === 'single') onBrushCell(cell, cell)
    else {
      const area = { start: cell, end: cell }
      onAreaStart(cell)
      setSelectedArea(onAreaEnd(area) ? area : null)
    }
  }

  /** Only sets the last cell. The `mouseup` listener of the window ends the drag, also outside the map. */
  const handleCellUp = (x: number, y: number) => extendArea({ x, y })

  /** A running stroke continues when the mouse returns, but without a line to where it left. */
  const handleMapLeave = () => {
    lastPaintedCellRef.current = null
  }

  return { selectedArea, isAreaDragging, resetArea, handleCellDown, handleCellHover, handleCellUp, handleCellUse, handleMapLeave }
}
