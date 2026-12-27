import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppDispatch } from '../../../app/hooks'
import { editorApi, useCreateEventMutation, useDeleteEventMutation, useUpdateEntryPointMutation, useUpdateEventMutation } from '../api/editorApi'
import { createSaveQueue, errorStatus, isTemporaryError, type SaveQueueState } from '../model/saveQueue'
import type { EntryPoint, EventRequest, MapEvent } from '../model/types'

const SAVE_DELAY_MS = 500
const LEAVE_TIMEOUT_MS = 5000

type GameStartChange = { type: 'gameStart'; projectId: number; mapId: number | null; entryPoint: EntryPoint | null }

type EventChange =
  | GameStartChange
  | { type: 'create'; mapId: number; event: EventRequest; createdId?: number }
  | { type: 'update'; mapId: number; event: MapEvent }
  | { type: 'delete'; mapId: number; event: MapEvent }

export type EventSaveState = { isSaving: boolean; failedEventNames: string[] }

/**
 * Creates, changes and deletes events, moves the Game Start of the project, and keeps changes that could not be saved.
 * Property edits of the selected event are sent after a short delay, or at once when it is deselected.
 */
export function useEventSaves(serverEvents: MapEvent[], selectedEventId: number | null) {
  const [createEventRequest] = useCreateEventMutation()
  const [updateEventRequest] = useUpdateEventMutation()
  const [deleteEventRequest] = useDeleteEventMutation()
  const [updateEntryPoint] = useUpdateEntryPointMutation()
  const dispatch = useAppDispatch()
  /** The Game Start that is not stored yet. */
  const [gameStartEdit, setGameStartEdit] = useState<GameStartChange | null>(null)
  /** Events with property edits that are not stored yet, by ID. */
  const [edits, setEdits] = useState<ReadonlyMap<number, MapEvent>>(new Map())
  /** Edits that were not handed to the queue yet. */
  const waitingRef = useRef(new Map<number, { event: MapEvent; timer: ReturnType<typeof setTimeout> }>())
  /**
   * Negative keys for what has no event ID. A created event uses the one of its cell, so that placing it again replaces a
   * failed attempt. The Game Start uses the one of its project.
   */
  const extraKeysRef = useRef(new Map<string, number>())
  const [queueState, setQueueState] = useState<SaveQueueState<EventChange>>({ isSaving: false, failed: [] })

  /** With a stored version, keeps an edit that is newer. */
  const forgetEdit = (eventId: number, stored?: MapEvent) => setEdits((current) => {
    if (!current.has(eventId) || (stored && current.get(eventId) !== stored)) return current
    const next = new Map(current)
    next.delete(eventId)
    return next
  })

  const send = async (change: EventChange) => {
    if (change.type === 'gameStart') {
      const { projectId } = change
      const { entryPoint } = await updateEntryPoint({ projectId, entryPoint: change.entryPoint }).unwrap()
      // Shown until the project list is loaded again.
      dispatch(editorApi.util.updateQueryData('listProjects', undefined, (projects) => {
        const project = projects.find(({ id }) => id === projectId)
        if (project) project.entryPoint = entryPoint
      }))
      setGameStartEdit((current) => (current === change ? null : current))
      return
    }
    const { mapId, event } = change
    if (change.type === 'create') {
      change.createdId = (await createEventRequest({ mapId, body: change.event }).unwrap()).id
    } else if (change.type === 'delete') {
      await deleteEventRequest({ eventId: change.event.id, mapId }).unwrap().catch((error) => {
        // Somebody else deleted it already.
        if (errorStatus(error) !== 404) throw error
      })
    } else {
      const { name, x, y, type, iconTile, properties } = event
      await updateEventRequest({ eventId: change.event.id, mapId, body: { name, x, y, type, iconTile, properties } }).unwrap()
      forgetEdit(change.event.id, change.event)
    }
  }

  const [queue] = useState(() => createSaveQueue<EventChange>({
    send,
    // The server may have created the event although the response was lost. Repeating that would place a second one.
    isRetryable: (error, change) => change.type !== 'create' && isTemporaryError(error),
    onChange: setQueueState,
  }))

  const save = (key: number, change: EventChange) => queue.save(key, change, { keepOnFailure: true }).catch(() => {})

  const extraKey = (name: string) => {
    const key = extraKeysRef.current.get(name) ?? -(extraKeysRef.current.size + 1)
    extraKeysRef.current.set(name, key)
    return key
  }

  /** Null removes it. */
  const saveGameStart = (projectId: number, entryPoint: EntryPoint | null) => {
    const change: GameStartChange = { type: 'gameStart', projectId, mapId: entryPoint?.mapId ?? null, entryPoint }
    setGameStartEdit(change)
    void save(extraKey(`game-start:${projectId}`), change)
  }

  /** For an entry point that was stored in another way after a failed change. */
  const discardGameStart = () => {
    setGameStartEdit(null)
    queue.dropAll(({ type }) => type === 'gameStart')
  }

  const cancelTimer = (eventId: number) => {
    clearTimeout(waitingRef.current.get(eventId)?.timer)
    waitingRef.current.delete(eventId)
  }

  const sendEdit = (event: MapEvent) => {
    cancelTimer(event.id)
    void save(event.id, { type: 'update', mapId: event.mapId, event })
  }

  const sendWaitingEdits = () => [...waitingRef.current.values()].forEach(({ event }) => sendEdit(event))

  const updateEvent = (previous: MapEvent, properties: Record<string, unknown>) => {
    const event = { ...previous, properties }
    setEdits((current) => new Map(current).set(event.id, event))
    cancelTimer(event.id)
    waitingRef.current.set(event.id, { event, timer: setTimeout(() => sendEdit(event), SAVE_DELAY_MS) })
  }

  const deleteEvent = useCallback((event: MapEvent) => {
    cancelTimer(event.id)
    forgetEdit(event.id)
    void save(event.id, { type: 'delete', mapId: event.mapId, event })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Returns the ID of the event, or null if it could not be created yet. */
  const createEvent = async (mapId: number, event: EventRequest): Promise<number | null> => {
    const key = extraKey(`${mapId}:${event.x},${event.y}`)
    const change: EventChange = { type: 'create', mapId, event }
    await save(key, change)
    return change.createdId ?? null
  }

  useEffect(() => sendWaitingEdits, [selectedEventId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Without the editor, nobody would see or stop further retries.
  useEffect(() => {
    queue.setRetrying(true)
    return () => {
      sendWaitingEdits()
      queue.retry()
      queue.setRetrying(false)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Whether a change of any event is not stored yet. */
  const hasPendingEvents = () => waitingRef.current.size > 0 || !queue.isEmpty()

  // The browser asks before closing the tab while a change is not stored yet.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasPendingEvents()) return
      event.preventDefault()
      sendWaitingEdits()
      queue.retry()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves all changes, but waits only a few seconds. Keeps what could not be saved. */
  const finishEventSaves = () => {
    sendWaitingEdits()
    return queue.finish(LEAVE_TIMEOUT_MS)
  }

  /** Drops the changes of a deleted map, or all changes without a map. */
  const discardEvents = (mapId?: number) => {
    const isDropped = (event: { mapId: number | null }) => mapId === undefined || event.mapId === mapId
    for (const { event } of [...waitingRef.current.values()]) if (isDropped(event)) cancelTimer(event.id)
    setEdits((current) => new Map([...current].filter(([, event]) => !isDropped(event))))
    setGameStartEdit((current) => (current && isDropped(current) ? null : current))
    queue.dropAll(isDropped)
  }

  /** Adds the edits that are not stored yet to events of any map. */
  const withUnsavedChanges = useCallback((stored: MapEvent[]) => stored.map((event) => {
    const edit = edits.get(event.id)
    return edit ? { ...event, properties: edit.properties } : event
  }), [edits])
  const events = useMemo(() => withUnsavedChanges(serverEvents), [serverEvents, withUnsavedChanges])

  const eventSaveState: EventSaveState = {
    isSaving: queueState.isSaving || edits.size > 0 || gameStartEdit !== null,
    failedEventNames: queueState.failed.map((change) => (change.type === 'gameStart' ? 'Game Start' : change.event.name)),
  }

  return { events, withUnsavedChanges, gameStartEdit, saveGameStart, discardGameStart, eventSaveState, createEvent, updateEvent, deleteEvent, finishEventSaves, hasPendingEvents, discardEvents, retryEventSaves: queue.retry }
}
