import { useState } from 'react'
import type { InspectorGroupId } from './playerDraft'

/** Whether a group is open, and how to change it. */
export type GroupState = (id: InspectorGroupId) => { isOpen: boolean; onToggle: () => void }

/** The groups of all inspectors of the dialog. All are open at first, because they fit. */
export function useGroups() {
  const [closed, setClosed] = useState<ReadonlySet<InspectorGroupId>>(new Set())
  const setOpen = (id: InspectorGroupId, isOpen: boolean) => setClosed((current) => {
    const next = new Set(current)
    if (isOpen) next.delete(id)
    else next.add(id)
    return next
  })
  const groups: GroupState = (id) => ({ isOpen: !closed.has(id), onToggle: () => setOpen(id, closed.has(id)) })
  return { groups, openGroup: (id: InspectorGroupId) => setOpen(id, true), openAll: () => setClosed(new Set()) }
}
