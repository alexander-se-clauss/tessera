import { useEffect, useMemo } from 'react'
import { shallowEqual } from 'react-redux'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { editorApi } from '../api/editorApi'
import type { MapEvent } from '../model/types'

/** Loads the events of several maps and keeps them up to date. Maps that are not loaded are missing in `events`. */
export function useEventsOfMaps(mapIds: number[]) {
  const dispatch = useAppDispatch()
  const key = mapIds.join()
  const ids = useMemo(() => key.split(',').filter(Boolean).map(Number), [key])

  useEffect(() => {
    const queries = ids.map((id) => dispatch(editorApi.endpoints.listEvents.initiate(id)))
    return () => queries.forEach((query) => query.unsubscribe())
  }, [dispatch, ids])

  const lists = useAppSelector((state) => ids.map((id) => editorApi.endpoints.listEvents.select(id)(state).data), shallowEqual)
  const hasFailed = useAppSelector((state) => ids.some((id) => {
    const { data, isError } = editorApi.endpoints.listEvents.select(id)(state)
    return isError && !data
  }))
  const events = useMemo(
    () => new Map(ids.flatMap((id, index): Array<[number, MapEvent[]]> => (lists[index] ? [[id, lists[index]]] : []))),
    [ids, lists],
  )
  const retry = () => {
    for (const id of ids) if (!events.has(id)) dispatch(editorApi.endpoints.listEvents.initiate(id, { subscribe: false, forceRefetch: true }))
  }
  return { events, hasFailed, retry }
}
