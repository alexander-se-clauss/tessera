import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { GAME_START_SELECTION, selectSelectedEventId, selectSelectedEventTypeForPlacement, setSelectedCell, setSelectedEventId } from '../model/editorSlice'
import { eventsInArea } from '../model/mapTools'
import { defaultEventProperties } from '../model/mapEdits'
import { newEventRequest } from '../model/placement'
import type { StoryPhase } from '../model/story'
import { newStorySource } from '../model/storyEvent'
import type { EventRequest, MapEvent, SelectedArea, SelectedCell } from '../model/types'
import { findEventAt } from '../model/utils'
import { useSameView } from './useSameView'

type UseEventPlacementParams = {
  events: MapEvent[]
  /** The return routes on the map. They can only be selected. */
  returnWarps: MapEvent[]
  storyPhases: StoryPhase[]
  /** The phase chosen in the editor. Null for the built-in one. */
  phaseId: string | null
  /** Where Game Start is on the map, or null. */
  gameStart: SelectedCell | null
  /** Saves the event. Returns its ID, or null if it could not be created. */
  createEvent: (mapId: number, event: EventRequest) => Promise<number | null>
  /** Moves the Game Start of the project to the cell. */
  placeGameStart: (mapId: number, cell: SelectedCell) => void
  /** Saves the deletion. */
  deleteEvent: (event: MapEvent) => void
}

/** Places, selects and deletes events. Leaves saving to its caller. */
export function useEventPlacement({ events, returnWarps, storyPhases, phaseId, gameStart, createEvent, placeGameStart, deleteEvent }: UseEventPlacementParams) {
  const dispatch = useAppDispatch()
  const watchView = useSameView()
  const selectedId = useAppSelector(selectSelectedEventId)
  const chosenType = useAppSelector(selectSelectedEventTypeForPlacement)

  /** Selects the placed event of the cell. Another click goes on to the return routes there, the one that runs first. Game Start is only selected without them, so that it never replaces an event that is edited. */
  const selectEvent = ({ x, y }: SelectedCell) => {
    const placed = findEventAt(events, x, y)
    const routes = returnWarps.filter((route) => route.x === x && route.y === y).reverse()
    const ids = [...(placed ? [placed] : []), ...routes].map(({ id }) => id)
    if (ids.length === 0 && gameStart?.x === x && gameStart.y === y) ids.push(GAME_START_SELECTION)
    const next = selectedId === null ? 0 : (ids.indexOf(selectedId) + 1) % ids.length
    dispatch(setSelectedCell(null))
    dispatch(setSelectedEventId(ids[next] ?? null))
  }

  /** Places an event of the chosen type. Selects the event in the cell if none is chosen. */
  const brushEvent = (mapId: number, cell: SelectedCell) => {
    if (!chosenType) {
      selectEvent(cell)
      return
    }
    dispatch(setSelectedCell(null))
    if (chosenType === 'game_start') {
      dispatch(setSelectedEventId(null))
      placeGameStart(mapId, cell)
      return
    }
    let properties = defaultEventProperties(chosenType)
    if (chosenType === 'advance_story') {
      const fromPhase = newStorySource(storyPhases, phaseId)
      // The last named phase was deleted after the tool was chosen.
      if (!fromPhase) return
      properties = { ...properties, fromPhase }
    }
    const isSameView = watchView()
    void createEvent(mapId, newEventRequest(chosenType, cell, properties)).then((createdId) => {
      if (createdId !== null && isSameView()) dispatch(setSelectedEventId(createdId))
    })
  }

  const removeEvent = (event: MapEvent) => {
    deleteEvent(event)
    dispatch(setSelectedEventId(null))
  }

  const eraseEventAt = ({ x, y }: SelectedCell) => {
    dispatch(setSelectedCell(null))
    const event = findEventAt(events, x, y)
    if (event) deleteEvent(event)
    dispatch(setSelectedEventId(null))
  }

  const eraseEventsInArea = (area: SelectedArea) => {
    for (const event of eventsInArea(events, area)) deleteEvent(event)
    dispatch(setSelectedEventId(null))
  }

  return { selectEvent, brushEvent, removeEvent, eraseEventAt, eraseEventsInArea }
}
