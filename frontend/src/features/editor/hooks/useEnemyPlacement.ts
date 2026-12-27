import type { Dispatch, SetStateAction } from 'react'
import { setSelectedEnemyId } from '../model/editorSlice'
import { enemyList } from '../model/enemies'
import type { EnemyType, GameMap, PlacedEnemy } from '../model/types'
import { usePlacements } from './usePlacements'

type UseEnemyPlacementParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  enemyTypes: EnemyType[]
}

/** Places, selects, moves and changes the enemies of the draft. The brush places the chosen enemy type. */
export function useEnemyPlacement({ draftMap, setDraftMap, enemyTypes }: UseEnemyPlacementParams) {
  return usePlacements<PlacedEnemy, string>({
    draftMap, setDraftMap, list: enemyList, setSelectedId: setSelectedEnemyId,
    create: (enemyTypeId, cell) => (
      enemyTypes.some(({ id }) => id === enemyTypeId) ? { id: crypto.randomUUID(), enemyTypeId, ...cell, facing: 'down', returns: 'on_room_exit' } : null
    ),
  })
}
