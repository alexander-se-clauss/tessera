import { useEffect, useRef, useState } from 'react'
import { useUpdateMapGroupMutation } from '../api/editorApi'
import { toMapGroupRequest } from '../model/mapGroups'
import type { MapGroup } from '../model/types'

type GroupChanges = { name?: string; minCols?: number; minRows?: number }

/**
 * Saves changes to a group. The API only accepts complete groups, so a request with outdated values would revert
 * an earlier change. Therefore requests run one after the other, and each one contains all changes saved before it,
 * also those that `group` does not show yet because the list is still loading.
 * Use it with one group only.
 */
export function useMapGroupChanges(group: MapGroup, projectId: number) {
  const [updateMapGroup] = useUpdateMapGroupMutation()
  // Saved changes that are not in `group` yet. The ref is for requests that start before the next rendering.
  const [saved, setSaved] = useState<GroupChanges>({})
  const latest = useRef({ group, saved })
  const lastRequest = useRef<Promise<unknown>>(Promise.resolve())

  const updateSaved = (changes: GroupChanges) => {
    latest.current.saved = changes
    setSaved(changes)
  }

  useEffect(() => {
    latest.current.group = group
    const current = latest.current.saved
    const missing = Object.entries(current).filter(([key, value]) => group[key as keyof GroupChanges] !== value)
    if (missing.length < Object.keys(current).length) updateSaved(Object.fromEntries(missing))
  }, [group])

  const save = (changes: GroupChanges) => {
    const request = lastRequest.current.then(async () => {
      const { group: loaded, saved: earlier } = latest.current
      await updateMapGroup({ groupId: loaded.id, projectId, body: toMapGroupRequest(loaded, { ...earlier, ...changes }) }).unwrap()
      updateSaved({ ...latest.current.saved, ...changes })
    })
    // A failed request must not block the next one.
    lastRequest.current = request.catch(() => {})
    return request
  }

  return { savedGroup: { ...group, ...saved }, save }
}
