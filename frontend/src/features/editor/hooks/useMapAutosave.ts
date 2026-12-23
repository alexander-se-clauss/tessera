import { useCallback, useEffect, useEffectEvent, useRef, useState, type SetStateAction } from 'react'
import { createSaveQueue } from '../model/saveQueue'
import { useGetMapQuery, useUpdateMapMutation } from '../api/editorApi'
import type { GameMap, MapUpdateRequest } from '../model/types'

const AUTOSAVE_DELAY_MS = 800
const LEAVE_TIMEOUT_MS = 5000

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

/** Why the active map is not shown. */
export type MapLoadState = 'loading' | 'failed'

/** Loads the active map into a local draft and saves the draft after each change. */
export function useMapAutosave(activeMapId: number | null) {
  const [draft, setDraftState] = useState<GameMap | null>(null)
  /** The current draft, also between an edit and the next render. */
  const draftMapRef = useRef(draft)
  /** The version of the draft that was loaded or sent last. Edits always create a new object. */
  const savedMapRef = useRef<GameMap | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: response, startedTimeStamp = 0, isError, isFetching, refetch } = useGetMapQuery(activeMapId as number, { skip: !activeMapId })
  const responseId = response?.id ?? null
  const responseUpdatedAt = response?.updatedAt ?? null
  const [updateMap, { fulfilledTimeStamp: lastSavedAt = 0 }] = useUpdateMapMutation()
  const [saveQueue] = useState(() => createSaveQueue<GameMap>(async (map) => {
    await updateMap({ mapId: map.id, body: toMapUpdateRequest(map) }).unwrap()
  }))
  const readResponse = useEffectEvent(() => ({ loaded: response, wasRequestedBeforeSave: startedTimeStamp < lastSavedAt }))

  const hasUnsavedChanges = () => draftMapRef.current !== null && draftMapRef.current !== savedMapRef.current

  const replaceDraft = (next: GameMap | null) => {
    draftMapRef.current = next
    setDraftState(next)
  }

  /** Ignores edits that were started while another map was active. */
  const setDraftMap = useCallback((action: SetStateAction<GameMap | null>) => {
    const current = draftMapRef.current
    if (current?.id !== activeMapId) return
    const next = typeof action === 'function' ? action(current) : action
    draftMapRef.current = next
    setDraftState(next)
  }, [activeMapId])

  const showSavedMap = (map: GameMap) => {
    savedMapRef.current = map
    replaceDraft(map)
  }

  const persistDraft = async () => {
    const map = draftMapRef.current
    if (!map || !hasUnsavedChanges()) return
    savedMapRef.current = map
    try {
      await saveQueue.save(map.id, map)
    } catch {
      if (savedMapRef.current === map) savedMapRef.current = null
    }
  }

  useEffect(() => {
    if (!hasUnsavedChanges()) return
    timerRef.current = setTimeout(() => void persistDraft(), AUTOSAVE_DELAY_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [draft, updateMap]) // eslint-disable-line react-hooks/exhaustive-deps

  // Save immediately on unmount
  useEffect(() => {
    return () => void persistDraft()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Every way to leave a map changes `activeMapId`.
    if (draftMapRef.current?.id !== activeMapId) void persistDraft()

    const { loaded, wasRequestedBeforeSave } = readResponse()
    if (!activeMapId) {
      replaceDraft(null)
      return
    }
    const pending = saveQueue.pending(activeMapId)
    if (pending && draftMapRef.current?.id !== activeMapId) {
      showSavedMap(pending)
      return
    }
    if (loaded?.id !== activeMapId) return
    // The response may be older than the draft. Every save loads the map again, so a current one will follow.
    const isOutdated = hasUnsavedChanges() || pending !== undefined || wasRequestedBeforeSave
    if (draftMapRef.current?.id === loaded.id && isOutdated) return
    showSavedMap({ ...loaded, objects: loaded.objects ?? [] })
  }, [activeMapId, responseId, responseUpdatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // The browser asks before closing the tab while a change is not stored yet.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges() && saveQueue.isEmpty()) return
      event.preventDefault()
      void persistDraft()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves unsaved changes and waits for all running saves, but not longer than a few seconds. */
  const finishSaves = async () => {
    void persistDraft()
    let timeout: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      saveQueue.settled(),
      new Promise((resolve) => { timeout = setTimeout(resolve, LEAVE_TIMEOUT_MS) }),
    ])
    clearTimeout(timeout)
  }

  /** Drops the draft without saving it, for example because its map was deleted. */
  const discardDraft = () => replaceDraft(null)

  /** Saves unsaved changes at once instead of waiting for the timer. */
  const flushDraft = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    void persistDraft()
  }

  /** Saves the draft with a new name at once. Rejects and keeps the old name if saving fails. */
  const renameMap = async (name: string) => {
    const map = draftMapRef.current
    if (!map) return
    const wasUnsaved = hasUnsavedChanges()
    // The request contains all changes, so the timer must not send them again with the old name.
    savedMapRef.current = map
    const renamed = { ...map, name }
    try {
      await saveQueue.save(map.id, renamed)
    } catch (error) {
      // The draft is `renamed` if the map was left and opened again in the meantime.
      if (draftMapRef.current === renamed) showSavedMap(map)
      // A copy counts as an unsaved change and starts the timer again.
      if (wasUnsaved && draftMapRef.current === map) replaceDraft({ ...map })
      throw error
    }
    const current = draftMapRef.current
    if (current?.id !== map.id) return
    if (current === map) showSavedMap({ ...map, name })
    else replaceDraft({ ...current, name })
  }

  // Until the active map is loaded, the draft still contains the previous one.
  const draftMap = draft?.id === activeMapId ? draft : null
  const loadState: MapLoadState | null = !activeMapId || draftMap ? null : isError && !isFetching ? 'failed' : 'loading'

  return { draftMap, loadState, retryLoad: refetch, setDraftMap, flushDraft, finishSaves, discardDraft, renameMap }
}
