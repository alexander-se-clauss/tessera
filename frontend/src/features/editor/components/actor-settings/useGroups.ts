import { useState } from 'react'

/** Whether a group is open, and how to change it. */
export type GroupState<Id extends string> = (id: Id) => { isOpen: boolean; onToggle: () => void }

const NONE: never[] = []

/** The groups of all inspectors of the dialog. They are open at first, except for those that are rarely needed. */
export function useGroups<Id extends string>(closedAtFirst: Id[] = NONE) {
  const [closed, setClosed] = useState<ReadonlySet<Id>>(new Set(closedAtFirst))
  const setOpen = (id: Id, isOpen: boolean) => setClosed((current) => {
    const next = new Set(current)
    if (isOpen) next.delete(id)
    else next.add(id)
    return next
  })
  const groups: GroupState<Id> = (id) => ({ isOpen: !closed.has(id), onToggle: () => setOpen(id, closed.has(id)) })
  return { groups, openGroup: (id: Id) => setOpen(id, true), reset: () => setClosed(new Set(closedAtFirst)) }
}
