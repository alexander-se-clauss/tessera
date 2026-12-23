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
  /** The version of the draft that was loaded or sent last. Edits always create a new object. */
  const savedMapRef = useRef<GameMap | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: response } = useGetMapQuery(activeMapId as number, { skip: !activeMapId })
  const readResponse = useEffectEvent(() => response)
  const responseId = response?.id ?? null
  const responseUpdatedAt = response?.updatedAt ?? null
  const [updateMap] = useUpdateMapMutation()

  const persist = async (map: GameMap) => {
    savedMapRef.current = map
    try {
      return await updateMap({ mapId: map.id, body: toMapUpdateRequest(map) }).unwrap()
    } catch (error) {
      if (savedMapRef.current === map) savedMapRef.current = null
      throw error
    }
  }

  const showServerMap = (map: GameMap) => {
    savedMapRef.current = map
    setDraftMap(map)
  }

  useEffect(() => {
    draftMapRef.current = draftMap
  }, [draftMap])

  useEffect(() => {
    if (!draftMap || draftMap === savedMapRef.current) return
    timerRef.current = setTimeout(() => {
      void persist(draftMap).catch(() => {})
    }, AUTOSAVE_DELAY_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [draftMap, updateMap]) // eslint-disable-line react-hooks/exhaustive-deps

  // Save immediately on unmount
  useEffect(() => {
    return () => {
      const map = draftMapRef.current
      if (map && map !== savedMapRef.current) void persist(map).catch(() => {})
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const loaded = readResponse()
    if (loaded && loaded.id === activeMapId) {
      showServerMap({ ...loaded, objects: loaded.objects ?? [] })
    } else if (!activeMapId) {
      setDraftMap(null)
    }
  }, [activeMapId, responseId, responseUpdatedAt])

  /** Saves unsaved changes at once instead of waiting for the timer. Call it before another map is opened. */
  const flushDraft = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (draftMap && draftMap !== savedMapRef.current) void persist(draftMap).catch(() => {})
  }

  /** Saves this version of the map at once and replaces the draft with the response. Rejects if saving fails. */
  const saveMap = async (map: GameMap) => {
    showServerMap(await persist(map))
  }

  return { draftMap, setDraftMap, flushDraft, saveMap }
}
