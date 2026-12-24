import type { Dispatch, SetStateAction } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { selectActiveMapId, setTemporaryEntryPoint } from '../model/editorSlice'
import type { GameMap } from '../model/types'

type UseSpawnPointParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  /** Saves the changes of the draft at once. */
  flushDraft: () => void
}

/** Sets and clears the "Test from here" cell of the open map. Saves it at once, because the preview starts there. */
export function useSpawnPoint({ draftMap, setDraftMap, flushDraft }: UseSpawnPointParams) {
  const dispatch = useAppDispatch()
  const activeMapId = useAppSelector(selectActiveMapId)

  const setSpawnPoint = (x: number, y: number) => {
    if (!activeMapId || !draftMap) return
    dispatch(setTemporaryEntryPoint({ mapId: activeMapId, x, y }))
    setDraftMap({ ...draftMap, spawnPoint: { x, y } })
    flushDraft()
  }

  const clearSpawnPoint = () => {
    if (!draftMap) return
    dispatch(setTemporaryEntryPoint(null))
    setDraftMap({ ...draftMap, spawnPoint: null })
    flushDraft()
  }

  return { setSpawnPoint, clearSpawnPoint }
}
