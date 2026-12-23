import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useGetMapQuery, useUpdateMapMutation } from '../api/editorApi'
import type { GameMap, MapUpdateRequest } from '../model/types'

const AUTOSAVE_DELAY_MS = 800

function toMapUpdateRequest(map: GameMap): MapUpdateRequest {
  return {
    name: map.name,
    width: map.width,
    height: map.height,
    tileWidth: map.tileWidth,
    tileHeight: map.tileHeight,
    layers: map.layers,
    objects: map.objects ?? [],
    spawnPoint: map.spawnPoint ?? null,
  }
}

/** Loads the active map into a local draft and saves the draft after each change. */
export function useMapAutosave(activeMapId: number | null) {
  const [draftMap, setDraftMap] = useState<GameMap | null>(null)
  const draftMapRef = useRef(draftMap)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: response } = useGetMapQuery(activeMapId as number, { skip: !activeMapId })
  const readResponse = useEffectEvent(() => response)
  const responseId = response?.id ?? null
  const responseUpdatedAt = response?.updatedAt ?? null
  const [updateMap] = useUpdateMapMutation()

  const persist = (map: GameMap) => updateMap({ mapId: map.id, body: toMapUpdateRequest(map) })

  useEffect(() => {
    draftMapRef.current = draftMap
  }, [draftMap])

  useEffect(() => {
    if (!draftMap) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      void persist(draftMap)
    }, AUTOSAVE_DELAY_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [draftMap, updateMap]) // eslint-disable-line react-hooks/exhaustive-deps

  // Save immediately on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null && draftMapRef.current) {
        clearTimeout(timerRef.current)
        void persist(draftMapRef.current)
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const loaded = readResponse()
    if (loaded && loaded.id === activeMapId) {
      setDraftMap({ ...loaded, objects: loaded.objects ?? [] })
    } else if (!activeMapId) {
      setDraftMap(null)
    }
  }, [activeMapId, responseId, responseUpdatedAt])

  /** Saves the draft at once instead of waiting for the timer. Call it before another map is opened. */
  const flushDraft = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (draftMap) void persist(draftMap).unwrap().catch(() => {})
  }

  /** Saves this version of the map at once and replaces the draft with the response. Rejects if saving fails. */
  const saveMap = async (map: GameMap) => {
    setDraftMap(await persist(map).unwrap())
  }

  return { draftMap, setDraftMap, flushDraft, saveMap }
}
