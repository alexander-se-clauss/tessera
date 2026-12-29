import { useCallback } from 'react'
import { useAppStore } from '../../../app/hooks'

/**
 * For answers that arrive late. Call the result when the request starts. It returns a check that tells whether the
 * same map, phase, group and tab are still open, so that the answer may change the selection.
 */
export function useSameView() {
  const store = useAppStore()
  return useCallback(() => {
    const before = store.getState().editor
    return () => {
      const now = store.getState().editor
      return now.activeMapId === before.activeMapId
        && now.activePhaseId === before.activePhaseId
        && now.activeGroupId === before.activeGroupId
        && now.activeTab === before.activeTab
    }
  }, [store])
}
