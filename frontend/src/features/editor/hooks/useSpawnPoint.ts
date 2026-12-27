import type { Dispatch, SetStateAction } from 'react'
import type { GameMap } from '../model/types'

type UseSpawnPointParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  /** Saves the changes of the draft at once. */
  flushDraft: () => void
}

/** Sets and clears the "Test from here" cell of the open map. Saves it at once, because the preview starts there. */
export function useSpawnPoint({ draftMap, setDraftMap, flushDraft }: UseSpawnPointParams) {
  const setSpawnPoint = (x: number, y: number) => {
    if (!draftMap) return
    setDraftMap({ ...draftMap, spawnPoint: { x, y } })
    flushDraft()
  }

  const clearSpawnPoint = () => {
    if (!draftMap) return
    setDraftMap({ ...draftMap, spawnPoint: null })
    flushDraft()
  }

  return { setSpawnPoint, clearSpawnPoint }
}
