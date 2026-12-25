import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCreateEventMutation, useDeleteEventMutation, useUpdateEventMutation } from '../api/editorApi'
import { createSaveQueue, errorStatus, isTemporaryError, type SaveQueueState } from '../model/saveQueue'
import type { EventRequest, MapEvent } from '../model/types'

const SAVE_DELAY_MS = 500
const LEAVE_TIMEOUT_MS = 5000

type EventChange =
  | { type: 'create'; mapId: number; event: EventRequest; createdId?: number }
  | { type: 'update'; mapId: number; event: MapEvent }
  | { type: 'delete'; mapId: number; event: MapEvent }

export type EventSaveState = { isSaving: boolean; failedEventNames: string[] }

/**
 * Creates, changes and deletes events, and keeps changes that could not be saved.
 * Property edits of the selected event are sent after a short delay, or at once when it is deselected.
 */
export function useEventSaves(serverEvents: MapEvent[], selectedEventId: number | null) {
  const [createEventRequest] = useCreateEventMutation()
  const [updateEventRequest] = useUpdateEventMutation()
  const [deleteEventRequest] = useDeleteEventMutation()
  /** Events with property edits that are not stored yet, by ID. */
  const [edits, setEdits] = useState<ReadonlyMap<number, MapEvent>>(new Map())
  /** Edits that were not handed to the queue yet. */
  const waitingRef = useRef(new Map<number, { event: MapEvent; timer: ReturnType<typeof setTimeout> }>())
  /** A created event has no ID yet. Its negative key belongs to the cell, so that placing it again replaces a failed attempt. */
  const createKeysRef = useRef(new Map<string, number>())
  const [queueState, setQueueState] = useState<SaveQueueState<EventChange>>({ isSaving: false, failed: [] })

  /** With a stored version, keeps an edit that is newer. */
  const forgetEdit = (eventId: number, stored?: MapEvent) => setEdits((current) => {
    if (!current.has(eventId) || (stored && current.get(eventId) !== stored)) return current
    const next = new Map(current)
    next.delete(eventId)
    return next
  })

  const send = async (change: EventChange) => {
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
    const cell = `${mapId}:${event.x},${event.y}`
    const key = createKeysRef.current.get(cell) ?? -(createKeysRef.current.size + 1)
    createKeysRef.current.set(cell, key)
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
    const isDropped = (event: { mapId: number }) => mapId === undefined || event.mapId === mapId
    for (const { event } of [...waitingRef.current.values()]) if (isDropped(event)) cancelTimer(event.id)
    setEdits((current) => new Map([...current].filter(([, event]) => !isDropped(event))))
    queue.dropAll(isDropped)
  }

  const events = useMemo(() => serverEvents.map((event) => {
    const edit = edits.get(event.id)
    return edit ? { ...event, properties: edit.properties } : event
  }), [edits, serverEvents])

  const eventSaveState: EventSaveState = {
    isSaving: queueState.isSaving || edits.size > 0,
    failedEventNames: queueState.failed.map((change) => change.event.name),
  }

  return { events, eventSaveState, createEvent, updateEvent, deleteEvent, finishEventSaves, hasPendingEvents, discardEvents, retryEventSaves: queue.retry }
}
