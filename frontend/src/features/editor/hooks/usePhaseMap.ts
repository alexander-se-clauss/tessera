import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react'
import { useAppSelector } from '../../../app/hooks'
import { selectActivePhaseId } from '../model/editorSlice'
import { editInPhase, type PlacementKind, resolveMap, revertPlacement } from '../model/phases'
import type { StoryPhase } from '../model/story'
import type { GameMap } from '../model/types'

type UsePhaseMapParams = {
  draftMap: GameMap | null
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  /** The same list until the story changes. */
  storyPhases: StoryPhase[]
}

/** Shows the draft as it is in the selected phase, and stores changes there. The draft itself always has all phases. */
export function usePhaseMap({ draftMap, setDraftMap, storyPhases }: UsePhaseMapParams) {
  const selectedPhaseId = useAppSelector(selectActivePhaseId)
  /** Null for the built-in phase, also after the selected one was deleted. */
  const phase = storyPhases.find(({ id }) => id === selectedPhaseId) ?? null
  const phaseId = phase?.id ?? null
  const phaseMap = useMemo(() => draftMap && resolveMap(draftMap, storyPhases, phaseId), [draftMap, phaseId, storyPhases])

  /** Belongs to the phase of this render. A late change through it is stored there, even if another one is selected by then. */
  const setPhaseMap = useCallback<Dispatch<SetStateAction<GameMap | null>>>((action) => {
    setDraftMap((current) => current && editInPhase(current, storyPhases, phaseId, (resolved) => (
      (typeof action === 'function' ? action(resolved) : action) ?? resolved
    )))
  }, [phaseId, setDraftMap, storyPhases])

  const revert = useCallback((kind: PlacementKind, id: string) => {
    if (phaseId !== null) setDraftMap((current) => current && revertPlacement(current, phaseId, kind, id))
  }, [phaseId, setDraftMap])

  return { phase, phaseMap, setPhaseMap, revert }
}
