import type { PayloadAction } from '@reduxjs/toolkit'
import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAppDispatch } from '../../../app/hooks'
import { setSelectedCell } from '../model/editorSlice'
import { addPlacement, changePlacement, erasePlacementsInArea, findPlacementAt, movePlacement, type Placement, type PlacementList } from '../model/placements'
import type { GameMap, SelectedArea, SelectedCell } from '../model/types'

type UsePlacementsParams<T extends Placement, Choice> = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  /** The same object in every render. */
  list: PlacementList<T>
  setSelectedId: (id: string | null) => PayloadAction<string | null>
  /** What the brush places for the choice, or null if the choice does not exist anymore. */
  create: (choice: Choice, cell: SelectedCell) => T | null
}

/** Places, selects, moves and changes the placements of one kind in the draft. */
export function usePlacements<T extends Placement, Choice>({ draftMap, setDraftMap, list, setSelectedId, create }: UsePlacementsParams<T, Choice>) {
  const dispatch = useAppDispatch()
  /** What the brush places. */
  const [choice, setChoice] = useState<Choice | null>(null)
  const draggedIdRef = useRef<string | null>(null)

  const selectAt = (cell: SelectedCell) => {
    const placement = findPlacementAt(draftMap ? list.of(draftMap) : [], cell)
    dispatch(setSelectedCell(null))
    dispatch(setSelectedId(placement?.id ?? null))
    return placement
  }

  /** Selects what is in the cell. It can be dragged from there. */
  const select = (cell: SelectedCell) => {
    draggedIdRef.current = selectAt(cell)?.id ?? null
    setChoice(null)
  }

  const drag = (cell: SelectedCell) => {
    const id = draggedIdRef.current
    if (id !== null) setDraftMap((current) => current && movePlacement(list, current, id, cell))
  }

  /** Places the choice. Selects what is in the cell if there is none. */
  const brush = (cell: SelectedCell) => {
    const placement = choice === null ? null : create(choice, cell)
    if (!placement) {
      selectAt(cell)
      return
    }
    setDraftMap((current) => current && addPlacement(list, current, placement))
    dispatch(setSelectedCell(null))
    dispatch(setSelectedId(placement.id))
  }

  const erase = (area: SelectedArea) => {
    setDraftMap((current) => current && erasePlacementsInArea(list, current, area))
    dispatch(setSelectedCell(null))
    dispatch(setSelectedId(null))
  }

  const update = useCallback((id: string, changes: Partial<Omit<T, 'id'>>) => {
    setDraftMap((current) => {
      const placement = current && list.of(current).find((candidate) => candidate.id === id)
      if (!current || !placement) return current
      const { x, y, ...others } = changes as Partial<Placement>
      const moved = x === undefined && y === undefined ? current : movePlacement(list, current, id, { x: x ?? placement.x, y: y ?? placement.y })
      return Object.keys(others).length > 0 ? changePlacement(list, moved, id, others as Partial<Omit<T, 'id'>>) : moved
    })
  }, [list, setDraftMap])

  return { choice, setChoice, select, drag, brush, erase, update }
}
