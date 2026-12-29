import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useAppSelector } from '../../../app/hooks'
import { selectActivePhaseId } from '../model/editorSlice'
import { conflictText, editInPhase, findBlockedEdit, laterChangesText, type PlacementKind, resolveMap, revertPlacement } from '../model/phases'
import type { StoryPhase } from '../model/story'
import type { GameMap } from '../model/types'

/** The last edit, if it was not done because of a later phase. */
export type BlockedEditNotice = {
  text: string
  /** Does it anyway, without the later changes. Null if that is not possible. */
  onConfirm: (() => void) | null
  onClose: () => void
}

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

  const [blocked, setBlocked] = useState<{ mapId: number; phaseId: string | null; text: string; confirm: (() => void) | null } | null>(null)

  /**
   * Belongs to the phase of this render. A late change through it is stored there, even if another one is selected by then.
   * A change that does not fit to a later phase is only reported, because the server would reject the map.
   */
  const setPhaseMap = useCallback<Dispatch<SetStateAction<GameMap | null>>>((action) => {
    const edit = (map: GameMap) => editInPhase(map, storyPhases, phaseId, (resolved) => (
      (typeof action === 'function' ? action(resolved) : action) ?? resolved
    ))
    let nextBlocked: typeof blocked = null
    setDraftMap((current) => {
      if (!current) return current
      const next = edit(current)
      const problem = findBlockedEdit(current, next, storyPhases)
      if (!problem) return next
      nextBlocked = {
        mapId: current.id, phaseId,
        text: problem.withoutLaterChanges ? laterChangesText(problem.conflicts, storyPhases) : conflictText(problem.conflicts[0], storyPhases),
        // Does the edit again, because the draft can be another one by then, for example after a save.
        confirm: problem.withoutLaterChanges && (() => setDraftMap((latest) => {
          if (!latest) return latest
          const edited = edit(latest)
          const latestProblem = findBlockedEdit(latest, edited, storyPhases)
          return latestProblem ? latestProblem.withoutLaterChanges ?? latest : edited
        })),
      }
      return current
    })
    setBlocked(nextBlocked)
  }, [phaseId, setDraftMap, storyPhases])

  const revert = useCallback((kind: PlacementKind, id: string) => {
    setBlocked(null)
    if (phaseId !== null) setDraftMap((current) => current && revertPlacement(current, phaseId, kind, id))
  }, [phaseId, setDraftMap])

  const isCurrent = blocked !== null && blocked.mapId === draftMap?.id && blocked.phaseId === phaseId
  const blockedEdit: BlockedEditNotice | null = isCurrent ? {
    text: blocked.text,
    onConfirm: blocked.confirm && (() => {
      setBlocked(null)
      blocked.confirm?.()
    }),
    onClose: () => setBlocked(null),
  } : null

  return { phase, phaseMap, setPhaseMap, revert, blockedEdit }
}
