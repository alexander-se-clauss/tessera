import { useCallback, useEffect, useEffectEvent, useRef, useState, type SetStateAction } from 'react'
import { createSaveQueue, type SaveQueueState } from '../model/saveQueue'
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

export type MapSaveState = { status: 'saved' | 'saving' } | { status: 'failed'; mapNames: string[] }

/** The server rejects the same request again on 4xx. Everything else, like a lost connection, can be temporary. */
function isRetryable(error: unknown) {
  const status = (error as { status?: unknown } | null)?.status
  return !(typeof status === 'number' && status >= 400 && status < 500)
}

/** Loads the active map into a local draft and saves the draft after each change. */
export function useMapAutosave(activeMapId: number | null) {
  const [draft, setDraftState] = useState<GameMap | null>(null)
  /** The current draft, also between an edit and the next render. */
  const draftMapRef = useRef(draft)
  /** The version of the draft that was loaded or sent last. Edits always create a new object. */
  const savedMapRef = useRef<GameMap | null>(null)
  const [savedMap, setSavedMap] = useState<GameMap | null>(null)
  const [queueState, setQueueState] = useState<SaveQueueState<GameMap>>({ isSaving: false, failed: [] })
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: response, startedTimeStamp = 0, isError, isFetching, refetch } = useGetMapQuery(activeMapId as number, { skip: !activeMapId })
  const responseId = response?.id ?? null
  const responseUpdatedAt = response?.updatedAt ?? null
  const [updateMap, { fulfilledTimeStamp: lastSavedAt = 0 }] = useUpdateMapMutation()
  const [saveQueue] = useState(() => createSaveQueue<GameMap>({
    send: async (map) => { await updateMap({ mapId: map.id, body: toMapUpdateRequest(map) }).unwrap() },
    isRetryable,
    onChange: setQueueState,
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

  const markAsSaved = (map: GameMap) => {
    savedMapRef.current = map
    setSavedMap(map)
  }

  const showSavedMap = (map: GameMap) => {
    markAsSaved(map)
    replaceDraft(map)
  }

  /** Hands the draft over to the queue, which is responsible for it from then on, also if saving fails. */
  const persistDraft = () => {
    const map = draftMapRef.current
    if (!map || !hasUnsavedChanges()) return
    markAsSaved(map)
    saveQueue.save(map.id, map, { keepOnFailure: true }).catch(() => {})
  }

  useEffect(() => {
    if (!hasUnsavedChanges()) return
    timerRef.current = setTimeout(persistDraft, AUTOSAVE_DELAY_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [draft, updateMap]) // eslint-disable-line react-hooks/exhaustive-deps

  // Save immediately on unmount. Without the editor, nobody would see or stop further retries.
  useEffect(() => {
    saveQueue.setRetrying(true)
    return () => {
      persistDraft()
      saveQueue.retry()
      saveQueue.setRetrying(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Every way to leave a map changes `activeMapId`.
    if (draftMapRef.current?.id !== activeMapId) persistDraft()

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
      persistDraft()
      saveQueue.retry()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves all changes, but waits only a few seconds. Then drops what could not be saved. */
  const finishSaves = async () => {
    persistDraft()
    saveQueue.retry()
    let timeout: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      saveQueue.settled(),
      new Promise((resolve) => { timeout = setTimeout(resolve, LEAVE_TIMEOUT_MS) }),
    ])
    clearTimeout(timeout)
    replaceDraft(null)
    saveQueue.dropAll()
  }

  /** Drops the draft and its running save, because its map was deleted. */
  const discardDraft = () => {
    const map = draftMapRef.current
    replaceDraft(null)
    if (map) saveQueue.drop(map.id)
  }

  /** Saves unsaved changes at once instead of waiting for the timer. */
  const flushDraft = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    persistDraft()
  }

  /** Saves the draft with a new name at once. Rejects and keeps the old name if saving fails. */
  const renameMap = async (name: string) => {
    const map = draftMapRef.current
    if (!map) return
    const wasUnsaved = hasUnsavedChanges() || saveQueue.pending(map.id) !== undefined
    // The request contains all changes, so the timer must not send them again with the old name.
    markAsSaved(map)
    const renamed = { ...map, name }
    try {
      await saveQueue.save(map.id, renamed, { keepOnFailure: false })
    } catch (error) {
      // The draft is `renamed` if the map was left and opened again in the meantime.
      if (draftMapRef.current === renamed) showSavedMap(map)
      if (wasUnsaved && !saveQueue.pending(map.id)) {
        saveQueue.save(map.id, map, { keepOnFailure: true }).catch(() => {})
      }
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

  const isEdited = draft !== null && draft !== savedMap
  const saveState: MapSaveState = queueState.failed.length > 0
    ? { status: 'failed', mapNames: queueState.failed.map((map) => map.name) }
    : { status: isEdited || queueState.isSaving ? 'saving' : 'saved' }

  return { draftMap, saveState, retrySaves: () => saveQueue.retry(), loadState, retryLoad: refetch, setDraftMap, flushDraft, finishSaves, discardDraft, renameMap }
}
