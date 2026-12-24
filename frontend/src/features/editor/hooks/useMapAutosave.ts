import { useCallback, useEffect, useEffectEvent, useRef, useState, type SetStateAction } from 'react'
import { useAppDispatch } from '../../../app/hooks'
import { createSaveQueue, errorStatus, isTemporaryError, type SaveQueueState } from '../model/saveQueue'
import { editorApi, useGetMapQuery, useUpdateMapMutation } from '../api/editorApi'
import type { GameMap, MapUpdateRequest } from '../model/types'

const AUTOSAVE_DELAY_MS = 800
const LEAVE_TIMEOUT_MS = 5000

/** The map was changed elsewhere since this version was loaded. */
const isConflict = (error: unknown) => errorStatus(error) === 409

function toMapUpdateRequest(map: GameMap, version: number): MapUpdateRequest {
  return {
    name: map.name,
    width: map.width,
    height: map.height,
    tileWidth: map.tileWidth,
    tileHeight: map.tileHeight,
    layers: map.layers,
    objects: map.objects ?? [],
    spawnPoint: map.spawnPoint ?? null,
    version,
  }
}

/** Why the active map is not shown. */
export type MapLoadState = 'loading' | 'failed'

export type MapSaveState =
  | { status: 'saved' | 'saving' }
  | { status: 'failed'; mapNames: string[] }
  /** The user has to choose between the own and the stored version. */
  | { status: 'conflict'; map: GameMap }

export type ConflictChoice = 'keepMine' | 'loadOther'

/** Loads the active map into a local draft and saves the draft after each change. */
export function useMapAutosave(activeMapId: number | null) {
  const dispatch = useAppDispatch()
  const [draft, setDraftState] = useState<GameMap | null>(null)
  /** The current draft, also between an edit and the next render. */
  const draftMapRef = useRef(draft)
  /** The version of the draft that was loaded or sent last. Edits always create a new object. */
  const savedMapRef = useRef<GameMap | null>(null)
  const [savedMap, setSavedMap] = useState<GameMap | null>(null)
  const [queueState, setQueueState] = useState<SaveQueueState<GameMap> & { conflicts: GameMap[] }>({ isSaving: false, failed: [], conflicts: [] })
  /** The stored version that the local content of each map is based on. Drafts are older than that after a save. */
  const [versions] = useState(() => new Map<number, number>())
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { data: response, startedTimeStamp = 0, isError, isFetching, refetch } = useGetMapQuery(activeMapId as number, { skip: !activeMapId })
  const responseId = response?.id ?? null
  const responseUpdatedAt = response?.updatedAt ?? null
  const [updateMap, { fulfilledTimeStamp: lastSavedAt = 0 }] = useUpdateMapMutation()
  const [saveQueue] = useState(() => {
    const queue = createSaveQueue<GameMap>({
      send: async (map) => {
        const version = versions.get(map.id) ?? map.version
        const saved = await updateMap({ mapId: map.id, body: toMapUpdateRequest(map, version) }).unwrap()
        versions.set(map.id, saved.version)
      },
      isRetryable: isTemporaryError,
      onChange: (state) => setQueueState({ ...state, conflicts: queue.failedWith(isConflict) }),
    })
    return queue
  })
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

  const showLoadedMap = (map: GameMap) => {
    versions.set(map.id, map.version)
    showSavedMap({ ...map, objects: map.objects ?? [] })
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
    showLoadedMap(loaded)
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

  const hasConflict = () => saveQueue.failedWith(isConflict).length > 0

  /**
   * Saves all changes, but waits only a few seconds. Returns whether the user has to resolve a conflict.
   * Keeps what could not be saved, so the editor must stay open.
   */
  const saveAndFindConflict = async (): Promise<boolean> => {
    persistDraft()
    await saveQueue.finish(LEAVE_TIMEOUT_MS, () => true)
    return hasConflict()
  }

  /**
   * Saves all changes, but waits only a few seconds. Then drops what could not be saved.
   * Returns false and keeps everything if the user has to resolve a conflict first.
   */
  const finishSaves = async (): Promise<boolean> => {
    persistDraft()
    await saveQueue.finish(LEAVE_TIMEOUT_MS, hasConflict)
    if (hasConflict()) return false
    replaceDraft(null)
    return true
  }

  /** Replaces the version that was stored elsewhere, or drops the own changes. Rejects if a request fails. */
  const resolveConflict = async (mapId: number, choice: ConflictChoice) => {
    const stored = await dispatch(editorApi.endpoints.getMap.initiate(mapId, { forceRefetch: true, subscribe: false })).unwrap()
    const draft = draftMapRef.current?.id === mapId ? draftMapRef.current : null
    if (choice === 'loadOther') {
      saveQueue.drop(mapId)
      if (draft) showLoadedMap(stored)
      return
    }
    const own = draft ?? saveQueue.pending(mapId)
    if (!own) return
    versions.set(mapId, stored.version)
    if (draft) markAsSaved(draft)
    await saveQueue.save(mapId, own, { keepOnFailure: true })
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
  const saveState: MapSaveState = queueState.conflicts.length > 0
    ? { status: 'conflict', map: queueState.conflicts[0] }
    : queueState.failed.length > 0
    ? { status: 'failed', mapNames: queueState.failed.map((map) => map.name) }
    : { status: isEdited || queueState.isSaving ? 'saving' : 'saved' }

  return { draftMap, saveState, retrySaves: () => saveQueue.retry(), loadState, retryLoad: refetch, setDraftMap, flushDraft, finishSaves, saveAndFindConflict, resolveConflict, discardDraft, renameMap }
}
