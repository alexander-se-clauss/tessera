import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAppDispatch } from '../../../app/hooks'
import { setSelectedCell, setSelectedEnemyId } from '../model/editorSlice'
import { changeEnemy, eraseEnemiesInArea, findEnemyAt, moveEnemy, placeEnemy } from '../model/enemies'
import type { EnemyType, GameMap, PlacedEnemy, SelectedArea, SelectedCell } from '../model/types'

type UseEnemyPlacementParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  enemyTypes: EnemyType[]
}

/** Places, selects, moves and changes the enemies of the draft. */
export function useEnemyPlacement({ draftMap, setDraftMap, enemyTypes }: UseEnemyPlacementParams) {
  const dispatch = useAppDispatch()
  /** The type that the brush places. */
  const [chosenEnemyTypeId, setChosenEnemyTypeId] = useState<string | null>(null)
  const draggedIdRef = useRef<string | null>(null)

  const select = (cell: SelectedCell) => {
    const enemy = findEnemyAt(draftMap?.enemies ?? [], cell)
    dispatch(setSelectedCell(null))
    dispatch(setSelectedEnemyId(enemy?.id ?? null))
    return enemy
  }

  /** Selects the enemy in the cell. It can be dragged from there. */
  const selectEnemy = (cell: SelectedCell) => {
    draggedIdRef.current = select(cell)?.id ?? null
    setChosenEnemyTypeId(null)
  }

  const dragEnemy = (cell: SelectedCell) => {
    const id = draggedIdRef.current
    if (id !== null) setDraftMap((current) => current && moveEnemy(current, id, cell))
  }

  /** Places an enemy of the chosen type. Selects the enemy in the cell if none is chosen. */
  const brushEnemy = (cell: SelectedCell) => {
    const enemyType = enemyTypes.find(({ id }) => id === chosenEnemyTypeId)
    if (!enemyType) {
      select(cell)
      return
    }
    const enemy: PlacedEnemy = { id: crypto.randomUUID(), enemyTypeId: enemyType.id, ...cell, facing: 'down' }
    setDraftMap((current) => current && placeEnemy(current, enemy))
    dispatch(setSelectedCell(null))
    dispatch(setSelectedEnemyId(enemy.id))
  }

  const eraseEnemies = (area: SelectedArea) => {
    setDraftMap((current) => current && eraseEnemiesInArea(current, area))
    dispatch(setSelectedCell(null))
    dispatch(setSelectedEnemyId(null))
  }

  const updateEnemy = useCallback((enemyId: string, { x, y, ...others }: Partial<Omit<PlacedEnemy, 'id'>>) => {
    setDraftMap((current) => {
      const enemy = current?.enemies.find(({ id }) => id === enemyId)
      if (!current || !enemy) return current
      const moved = x === undefined && y === undefined ? current : moveEnemy(current, enemyId, { x: x ?? enemy.x, y: y ?? enemy.y })
      return Object.keys(others).length > 0 ? changeEnemy(moved, enemyId, others) : moved
    })
  }, [setDraftMap])

  return { chosenEnemyTypeId, setChosenEnemyTypeId, selectEnemy, dragEnemy, brushEnemy, eraseEnemies, updateEnemy }
}
