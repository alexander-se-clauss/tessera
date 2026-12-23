import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import {
  selectActiveTab,
  selectActiveTilesetId,
  selectActiveMapId,
  selectSelectedTileIndex,
  selectSelectedEventTypeForPlacement,
  setActiveTab,
  setSelectedCell,
  setSelectedEventId,
  setSelectedEventTypeForPlacement,
  setSelectedObjectId,
  setSelectedTileIndex,
  setTemporaryEntryPoint,
} from '../model/editorSlice'
import type { DrawMode, EditorTab, GameMap, MapEvent, MapObject, ObjectType, SelectedArea, Tileset } from '../model/types'
import {
  cellArea,
  composedTileDefaultSolid,
  convertTileToObject,
  defaultEventProperties,
  eraseObjectAt,
  eraseObjectsInArea,
  eraseTiles,
  makeMapObject,
  paintTiles,
  placeObject,
  SOLID_CELL,
} from '../model/mapEdits'
import { createSaveQueue } from '../model/saveQueue'
import { findEventAt, findObjectAtCell, getLayerByType, normalizeSelectedArea, objectTypeForTile } from '../model/utils'
import {
  useCreateEventMutation,
  useCreateObjectTypeMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from '../api/editorApi'

function layerTypeForTab(tab: EditorTab) {
  if (tab === 'events') return 'event'
  if (tab === 'objects') return 'object'
  return tab
}

export type UseMapPainterParams = {
  draftMap: GameMap | null
  onUpdateDraftMap: React.Dispatch<React.SetStateAction<GameMap | null>>
  /** Saves the changes of the draft at once. */
  flushDraft: () => void
  events: MapEvent[]
  serverObjectTypes: ObjectType[]
  environmentTilesets: Tileset[]
  activeProjectId: number | null
}

export function useMapPainter({
  draftMap,
  onUpdateDraftMap: setDraftMap,
  flushDraft,
  events,
  serverObjectTypes,
  environmentTilesets,
  activeProjectId,
}: UseMapPainterParams) {
  const dispatch = useAppDispatch()
  const activeTab = useAppSelector(selectActiveTab)
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const activeMapId = useAppSelector(selectActiveMapId)
  const selectedTileIndex = useAppSelector(selectSelectedTileIndex)
  const selectedEventTypeForPlacement = useAppSelector(selectSelectedEventTypeForPlacement)

  const [drawMode, setDrawMode] = useState<DrawMode>('single')
  const [selectedArea, setSelectedArea] = useState<SelectedArea | null>(null)
  const [isAreaDragging, setIsAreaDragging] = useState(false)
  const [hoveredCell, setHoveredCell] = useState<{ x: number; y: number } | null>(null)
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; cellX: number; cellY: number } | null>(null)
  const [selectedObjectTypeId, setSelectedObjectTypeId] = useState<string | null>(null)
  const [localObjectTypes, setLocalObjectTypes] = useState<ObjectType[]>([])

  const drawModeRef = useRef(drawMode)
  const dragAreaRef = useRef<SelectedArea | null>(null)
  const draftMapRef = useRef(draftMap)
  const activeTabRef = useRef(activeTab)
  const isPaintDraggingRef = useRef(false)

  const [createObjectType] = useCreateObjectTypeMutation()
  const [createEvent] = useCreateEventMutation()
  const [updateEvent] = useUpdateEventMutation()
  const [deleteEvent] = useDeleteEventMutation()
  // Two saves of one event must not finish in the wrong order.
  const [eventSaveQueue] = useState(() => createSaveQueue<Parameters<typeof updateEvent>[0]>({
    send: async (update) => { await updateEvent(update).unwrap() },
    isRetryable: () => false,
    onChange: () => {},
  }))

  const objectTypes: ObjectType[] = [
    ...serverObjectTypes,
    ...localObjectTypes.filter((local) => !serverObjectTypes.some((server) => String(server.id) === String(local.id))),
  ]

  useEffect(() => {
    setLocalObjectTypes([])
  }, [activeProjectId])

  useEffect(() => {
    drawModeRef.current = drawMode
    draftMapRef.current = draftMap
    activeTabRef.current = activeTab
  }, [activeTab, draftMap, drawMode])

  const resetSelectedArea = () => {
    setSelectedArea(null)
    setIsAreaDragging(false)
    dragAreaRef.current = null
  }

  useEffect(() => {
    resetSelectedArea()
  }, [activeMapId, activeTilesetId, drawMode])

  useEffect(() => {
    setHoveredCell(null)
  }, [activeMapId])

  useEffect(() => {
    if (!isAreaDragging) return

    const previousUserSelect = document.body.style.userSelect
    const previousWebkitUserSelect = document.body.style.webkitUserSelect
    document.body.style.userSelect = 'none'
    document.body.style.webkitUserSelect = 'none'

    const handlePointerUp = () => {
      if (drawModeRef.current === 'erase') {
        const area = dragAreaRef.current
        const map = draftMapRef.current
        const layerType = layerTypeForTab(activeTabRef.current)
        if (area && activeTabRef.current === 'events') {
          const norm = normalizeSelectedArea(area)
          const eventsToDelete = events.filter((event) => (
            event.x >= norm.minX && event.x <= norm.maxX && event.y >= norm.minY && event.y <= norm.maxY
          ))
          for (const event of eventsToDelete) {
            void deleteEvent({ eventId: event.id, mapId: event.mapId }).unwrap().catch(() => {})
          }
          dispatch(setSelectedEventId(null))
        } else if (area && map && activeTabRef.current === 'objects') {
          setDraftMap(eraseTiles(eraseObjectsInArea(map, objectTypes, area), 'object', area))
          dispatch(setSelectedObjectId(null))
        } else if (area && map && layerType !== 'event' && layerType !== 'object') {
          if (getLayerByType(map, layerType)) setDraftMap(eraseTiles(map, layerType, area))
        }
        setSelectedArea(null)
      } else if (drawModeRef.current === 'area' && activeTabRef.current === 'collision') {
        const area = dragAreaRef.current
        if (area) setDraftMap((current) => (current ? paintTiles(current, 'collision', area, SOLID_CELL) : current))
        setSelectedArea(null)
      }
      dragAreaRef.current = null
      setIsAreaDragging(false)
    }

    window.addEventListener('mouseup', handlePointerUp)
    return () => {
      document.body.style.userSelect = previousUserSelect
      document.body.style.webkitUserSelect = previousWebkitUserSelect
      window.removeEventListener('mouseup', handlePointerUp)
    }
  }, [deleteEvent, dispatch, events, isAreaDragging, objectTypes]) // eslint-disable-line react-hooks/exhaustive-deps

  const findObjectLayerTileAtCell = (map: GameMap | null, x: number, y: number) => {
    const objectLayer = map ? getLayerByType(map, 'object') : null
    return objectLayer?.tiles.find((tile) => tile.x === x && tile.y === y) ?? null
  }

  const eraseObjectAtCell = (map: GameMap, x: number, y: number) => {
    const nextMap = eraseObjectAt(map, objectTypes, x, y)
    if (nextMap !== map) dispatch(setSelectedObjectId(null))
    return nextMap
  }

  const eraseActiveLayerCell = (x: number, y: number) => {
    if (activeTab === 'events') {
      dispatch(setSelectedCell(null))
      const existingEvent = findEventAt(events, x, y)
      if (existingEvent) {
        void deleteEvent({ eventId: existingEvent.id, mapId: existingEvent.mapId }).unwrap().catch(() => {})
      }
      dispatch(setSelectedEventId(null))
      return
    }

    if (!draftMap) return

    if (activeTab === 'objects') {
      dispatch(setSelectedCell(null))
      const existingObject = findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)
      if (existingObject) {
        setDraftMap(eraseObjectAtCell(draftMap, x, y))
        return
      }
      if (getLayerByType(draftMap, 'object')) {
        setDraftMap(eraseTiles(draftMap, 'object', cellArea(x, y)))
      }
      return
    }

    dispatch(setSelectedCell({ x, y }))
    const layerType = layerTypeForTab(activeTab)
    if (!getLayerByType(draftMap, layerType)) return
    setDraftMap(eraseTiles(draftMap, layerType, cellArea(x, y)))
  }

  const placeObjectAtCell = (objectType: ObjectType, x: number, y: number) => {
    const nextObject = makeMapObject(crypto.randomUUID(), objectType, x, y)
    setDraftMap((current) => (current ? placeObject(current, nextObject) : current))
    dispatch(setSelectedObjectId(nextObject.id))
    dispatch(setSelectedCell(null))
  }

  const ensureObjectTypeForTile = async (tilesetId: number | null, tileIndex: number | null) => {
    if (!activeProjectId || tilesetId == null || tileIndex == null) return null
    const existingObjectType = objectTypeForTile(objectTypes, tilesetId, tileIndex)
    if (existingObjectType) return existingObjectType
    const sourceTileset = environmentTilesets.find((tileset) => tileset.id === tilesetId)
    const sourceTile = sourceTileset?.tiles.find((tile) => tile.index === tileIndex)
    const tileName = sourceTile?.metadata.groupName
    const fallbackDefaultSolid = Boolean(
      sourceTile?.metadata.solid ??
      sourceTile?.metadata.defaultSolid ??
      (sourceTile?.metadata.defaultCollision != null
        ? String(sourceTile.metadata.defaultCollision) === 'solid'
        : composedTileDefaultSolid(sourceTileset, tileIndex)),
    )
    const created = await createObjectType({
      projectId: activeProjectId,
      body: {
        name: typeof tileName === 'string' && tileName.trim() ? tileName : `Object ${tileIndex}`,
        category: 'decoration',
        tilesetId,
        spanX: 1,
        spanY: 1,
        config: {
          visual: { tileIndex, spanX: 1, spanY: 1 },
          defaultSolid: fallbackDefaultSolid,
        },
      },
    }).unwrap()
    setLocalObjectTypes((current) => (
      current.some((objectType) => String(objectType.id) === String(created.id)) ? current : [...current, created]
    ))
    return created
  }

  const ensureObjectTypeForSelectedTile = () => ensureObjectTypeForTile(activeTilesetId, selectedTileIndex)

  const handleSelectTab = (tab: EditorTab) => {
    dispatch(setActiveTab(tab))
    dispatch(setSelectedCell(null))
    setSelectedArea(null)
    setIsAreaDragging(false)
    if (tab !== 'background') dispatch(setSelectedTileIndex(null))
    if (tab !== 'objects') {
      setSelectedObjectTypeId(null)
      dispatch(setSelectedObjectId(null))
    }
    if (tab !== 'events') {
      dispatch(setSelectedEventId(null))
      dispatch(setSelectedEventTypeForPlacement(null))
    }
  }

  /** Runs the select tool or the brush. */
  const handlePaintCell = (x: number, y: number) => {
    if (drawMode === 'select') {
      if (activeTab === 'events') {
        dispatch(setSelectedCell(null))
        const existingEvent = findEventAt(events, x, y)
        dispatch(setSelectedEventId(existingEvent?.id ?? null))
        dispatch(setSelectedObjectId(null))
      } else if (activeTab === 'objects') {
        dispatch(setSelectedCell(null))
        const existingObject = findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)
        if (existingObject) {
          dispatch(setSelectedObjectId(existingObject.id))
          dispatch(setSelectedEventId(null))
          dispatch(setSelectedTileIndex(null))
          setSelectedObjectTypeId(null)
          return
        }
        const objectLayerTile = findObjectLayerTileAtCell(draftMap, x, y)
        if (objectLayerTile) {
          void ensureObjectTypeForTile(objectLayerTile.tilesetId, objectLayerTile.tileIndex).then((objectType) => {
            if (!objectType) return
            const nextObject = makeMapObject(crypto.randomUUID(), objectType, x, y)
            setDraftMap((current) => (current ? convertTileToObject(current, nextObject) : current))
            dispatch(setSelectedObjectId(nextObject.id))
          }).catch(() => {})
        } else {
          dispatch(setSelectedObjectId(null))
        }
        dispatch(setSelectedEventId(null))
        dispatch(setSelectedTileIndex(null))
        setSelectedObjectTypeId(null)
      } else {
        dispatch(setSelectedCell({ x, y }))
        dispatch(setSelectedObjectId(null))
        dispatch(setSelectedEventId(null))
      }
      return
    }

    if (!draftMap) return

    if (activeTab === 'objects') {
      dispatch(setSelectedCell(null))
      const selectedObjectType = selectedObjectTypeId
        ? objectTypes.find((objectType) => String(objectType.id) === String(selectedObjectTypeId)) ?? null
        : null
      if (selectedObjectType) {
        placeObjectAtCell(selectedObjectType, x, y)
        return
      }
      if (selectedTileIndex != null) {
        void ensureObjectTypeForSelectedTile().then((objectType) => {
          if (objectType) {
            placeObjectAtCell(objectType, x, y)
            setSelectedObjectTypeId(objectType.id)
            dispatch(setSelectedTileIndex(null))
          }
        }).catch(() => {})
        return
      }
      const existingObject = findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)
      dispatch(setSelectedObjectId(existingObject?.id ?? null))
      return
    }

    if (activeTab === 'events') {
      dispatch(setSelectedCell(null))
      if (selectedEventTypeForPlacement) {
        void createEvent({
          mapId: draftMap.id,
          body: {
            name: selectedEventTypeForPlacement,
            x,
            y,
            type: selectedEventTypeForPlacement,
            iconTile: null,
            properties: defaultEventProperties(selectedEventTypeForPlacement),
          },
        }).unwrap().then((created) => {
          dispatch(setSelectedEventId(created.id))
        }).catch(() => {})
        return
      }
      const existingEvent = findEventAt(events, x, y)
      dispatch(setSelectedEventId(existingEvent?.id ?? null))
      return
    }

    dispatch(setSelectedCell({ x, y }))
    const paintLayerType = layerTypeForTab(activeTab)
    const selectedTile = selectedTileIndex !== null && activeTilesetId ? { tilesetId: activeTilesetId, tileIndex: selectedTileIndex } : null
    const tile = activeTab === 'collision' ? SOLID_CELL : selectedTile
    if (!tile) return
    setDraftMap(paintTiles(draftMap, paintLayerType, cellArea(x, y), tile))
  }

  const handlePaintSelectedArea = (tileIndex: number) => {
    if (!selectedArea || !draftMap || !activeTilesetId) { resetSelectedArea(); return }
    const layerType = layerTypeForTab(activeTab)
    if (layerType === 'event' || layerType === 'object') { resetSelectedArea(); return }
    if (!getLayerByType(draftMap, layerType)) return
    setDraftMap(paintTiles(draftMap, layerType, selectedArea, { tilesetId: activeTilesetId, tileIndex }))
    resetSelectedArea()
  }

  const handleEraseSelectedArea = () => {
    if (!selectedArea || !draftMap) { resetSelectedArea(); return }
    const layerType = layerTypeForTab(activeTab)
    if (layerType === 'event' || layerType === 'object') { resetSelectedArea(); return }
    if (!getLayerByType(draftMap, layerType)) { resetSelectedArea(); return }
    setDraftMap(eraseTiles(draftMap, layerType, selectedArea))
    resetSelectedArea()
  }

  const handleAreaSelectionStart = (x: number, y: number) => {
    if (drawMode === 'select') {
      handlePaintCell(x, y)
      return
    }
    if (drawMode !== 'area' && drawMode !== 'erase') {
      if (drawMode === 'single') {
        isPaintDraggingRef.current = true
        handlePaintCell(x, y)
        const onUp = () => {
          isPaintDraggingRef.current = false
          window.removeEventListener('mouseup', onUp)
        }
        window.addEventListener('mouseup', onUp)
      }
      return
    }
    if (activeTab === 'objects' || activeTab === 'events') {
      dispatch(setSelectedCell(null))
    } else {
      dispatch(setSelectedCell({ x, y }))
    }
    const startArea = { start: { x, y }, end: { x, y } }
    setSelectedArea(startArea)
    setIsAreaDragging(true)
    dragAreaRef.current = startArea
  }

  const handleCellHover = (x: number, y: number) => {
    setHoveredCell({ x, y })
    if (drawMode === 'single' && isPaintDraggingRef.current) {
      handlePaintCell(x, y)
      return
    }
    if ((drawMode !== 'area' && drawMode !== 'erase') || !isAreaDragging) return
    setSelectedArea((current) => (current ? { ...current, end: { x, y } } : current))
    if (dragAreaRef.current) dragAreaRef.current = { ...dragAreaRef.current, end: { x, y } }
  }

  /** A running drag continues when the mouse returns. */
  const handleMapLeave = () => {
    setHoveredCell(null)
  }

  /** Only sets the last cell. The `mouseup` listener of the window ends the drag, also outside the map. */
  const handleAreaSelectionEnd = (x: number, y: number) => {
    if ((drawMode !== 'area' && drawMode !== 'erase') || !isAreaDragging) return
    setSelectedArea((current) => (current ? { ...current, end: { x, y } } : current))
    if (dragAreaRef.current) dragAreaRef.current = { ...dragAreaRef.current, end: { x, y } }
  }

  const handleSetTemporaryEntryPoint = (x: number, y: number) => {
    if (!activeMapId || !draftMap) return
    dispatch(setTemporaryEntryPoint({ mapId: activeMapId, x, y }))
    setDraftMap({ ...draftMap, spawnPoint: { x, y } })
    flushDraft()
  }

  const handleEraseCell = (x: number, y: number) => {
    eraseActiveLayerCell(x, y)
  }

  const handleUpdateObject = useCallback((objectId: string, updates: Partial<MapObject>) => {
    setDraftMap((current) => {
      if (!current) return current
      return {
        ...current,
        objects: (current.objects ?? []).map((object) => (
          object.id === objectId ? { ...object, ...updates } : object
        )),
      }
    })
  }, [setDraftMap])

  /** The event may belong to a map that was left in the meantime, so this changes no selection. */
  const handleUpdateEventProperties = (event: MapEvent, properties: Record<string, unknown>, objectTypeId?: string | null) => (
    eventSaveQueue.save(event.id, {
      eventId: event.id,
      mapId: event.mapId,
      body: {
        name: event.name,
        x: event.x,
        y: event.y,
        type: event.type,
        iconTile: event.iconTile,
        properties,
        objectTypeId: objectTypeId ?? event.objectTypeId,
      },
    }, { keepOnFailure: false })
  )

  const handleDeleteEvent = async (event: MapEvent) => {
    await deleteEvent({ eventId: event.id, mapId: event.mapId }).unwrap()
    dispatch(setSelectedEventId(null))
  }

  const handleCellContextMenu = (mouseX: number, mouseY: number, cellX: number, cellY: number) => {
    if (activeTab === 'objects' && draftMap) {
      dispatch(setSelectedCell(null))
      setDraftMap(eraseObjectAtCell(draftMap, cellX, cellY))
      return
    }
    setContextMenu({ mouseX, mouseY, cellX, cellY })
  }

  const handleCloseContextMenu = () => {
    setContextMenu(null)
  }

  return {
    drawMode,
    setDrawMode,
    selectedArea,
    isAreaDragging,
    hoveredCell,
    contextMenu,
    selectedObjectTypeId,
    setSelectedObjectTypeId,
    objectTypes,
    handleSelectTab,
    handlePaintSelectedArea,
    handleEraseSelectedArea,
    handleAreaSelectionStart,
    handleAreaSelectionEnd,
    handleCellHover,
    handleMapLeave,
    handleEraseCell,
    handleCellContextMenu,
    handleCloseContextMenu,
    handleSetTemporaryEntryPoint,
    handleUpdateObject,
    handleUpdateEventProperties,
    handleDeleteEvent,
  }
}
