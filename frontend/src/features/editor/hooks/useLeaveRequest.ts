import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'

/** The changes could not be saved, so the user decides. */
export type LeaveRequest = { leave: () => void; stay: () => void }

type UseLeaveRequestParams = {
  hasPendingChanges: () => boolean
  /** Tries to store all changes. Reports a conflict, which the user has to resolve first. */
  save: () => Promise<'done' | 'conflict'>
  /** Drops the changes that are not stored. */
  discard: () => void
  onConflict: () => void
}

/**
 * Leaves the editor only after all changes are stored, or when the user agrees to lose them.
 * This includes the back and forward buttons of the browser.
 */
export function useLeaveRequest({ hasPendingChanges, save, discard, onConflict }: UseLeaveRequestParams) {
  const [leaveRequest, setLeaveRequest] = useState<LeaveRequest | null>(null)
  const isMountedRef = useRef(false)

  // Only back and forward. Other navigation comes from the editor itself, or from the end of the session.
  const blocker = useBlocker(({ historyAction }) => historyAction === 'POP' && hasPendingChanges())

  const leaveEditor = async (leave: () => void, stay: () => void = () => {}) => {
    const result = await save()
    // The session can end while saving, which closes the editor.
    if (!isMountedRef.current) return
    if (result === 'conflict') {
      stay()
      onConflict()
    } else if (hasPendingChanges()) {
      setLeaveRequest({
        leave: () => {
          setLeaveRequest(null)
          discard()
          leave()
        },
        stay: () => {
          setLeaveRequest(null)
          stay()
        },
      })
    } else {
      leave()
    }
  }

  const handleBlocked = useEffectEvent(() => {
    if (blocker.state === 'blocked') void leaveEditor(blocker.proceed, blocker.reset)
  })

  useEffect(() => {
    isMountedRef.current = true
    return () => { isMountedRef.current = false }
  }, [])

  useEffect(() => handleBlocked(), [blocker.state])

  return { leaveRequest, leaveEditor }
}
