import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import type { DrawMode, EditorTab, EventRequest, GameMap, MapEvent, MapObject, ObjectType, SelectedArea, SelectedCell, Tileset } from '../model/types'
import {
  cellArea,
  composedTileDefaultSolid,
  convertTileToObject,
  defaultEventProperties,
  eraseObjectAt,
  eraseTiles,
  makeMapObject,
  paintTileLine,
  paintTiles,
  placeObject,
  SOLID_CELL,
} from '../model/mapEdits'
import { brushTile, eraseAreaOnTab, eventsInArea, isTileTab } from '../model/mapTools'
import { resolveObjectTypeStates } from '../model/objectSolidity'
import { findEventAt, findObjectAtCell, getLayerByType, objectTypeForTile } from '../model/utils'
import { useCreateObjectTypeMutation } from '../api/editorApi'
import { useCanvasGestures } from './useCanvasGestures'

export type UseMapPainterParams = {
  draftMap: GameMap | null
  onUpdateDraftMap: React.Dispatch<React.SetStateAction<GameMap | null>>
  /** Saves the changes of the draft at once. */
  flushDraft: () => void
  events: MapEvent[]
  /** Returns the ID of the event, or null if it could not be created. */
  createEvent: (mapId: number, event: EventRequest) => Promise<number | null>
  deleteEvent: (event: MapEvent) => void
  serverObjectTypes: ObjectType[]
  environmentTilesets: Tileset[]
  activeProjectId: number | null
}

/** Connects the tools of the map area with the draft, the events and the selection. */
export function useMapPainter({
  draftMap,
  onUpdateDraftMap: setDraftMap,
  flushDraft,
  events,
  createEvent,
  deleteEvent,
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
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; cellX: number; cellY: number } | null>(null)
  const [selectedObjectTypeId, setSelectedObjectTypeId] = useState<string | null>(null)
  const [localObjectTypes, setLocalObjectTypes] = useState<ObjectType[]>([])

  /** Running and successful requests by project, tileset and tile, so that a tile gets only one object type. */
  const objectTypeRequestsRef = useRef(new Map<string, Promise<ObjectType>>())

  const [createObjectType] = useCreateObjectTypeMutation()

  // Every cell of the map gets this list, so it must stay the same while painting.
  const objectTypes: ObjectType[] = useMemo(() => resolveObjectTypeStates([
    ...serverObjectTypes,
    ...localObjectTypes.filter((local) => !serverObjectTypes.some((server) => String(server.id) === String(local.id))),
  ], environmentTilesets), [environmentTilesets, localObjectTypes, serverObjectTypes])

  useEffect(() => {
    setLocalObjectTypes([])
  }, [activeProjectId])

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
        deleteEvent(existingEvent)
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
      setDraftMap((current) => (current ? eraseTiles(current, 'object', cellArea(x, y)) : current))
      return
    }

    dispatch(setSelectedCell({ x, y }))
    setDraftMap((current) => (current ? eraseTiles(current, activeTab, cellArea(x, y)) : current))
  }

  const placeObjectAtCell = (objectType: ObjectType, x: number, y: number) => {
    const nextObject = makeMapObject(crypto.randomUUID(), objectType, x, y)
    setDraftMap((current) => (current ? placeObject(current, nextObject) : current))
    dispatch(setSelectedObjectId(nextObject.id))
    dispatch(setSelectedCell(null))
  }

  const createObjectTypeForTile = async (projectId: number, tilesetId: number, tileIndex: number) => {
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
      projectId,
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

  const ensureObjectTypeForTile = async (tilesetId: number | null, tileIndex: number | null) => {
    if (!activeProjectId || tilesetId == null || tileIndex == null) return null
    const existingObjectType = objectTypeForTile(objectTypes, tilesetId, tileIndex)
    if (existingObjectType) return existingObjectType
    const requests = objectTypeRequestsRef.current
    const key = `${activeProjectId}:${tilesetId}:${tileIndex}`
    const sharedRequest = requests.get(key)
    if (sharedRequest) return sharedRequest
    const request = createObjectTypeForTile(activeProjectId, tilesetId, tileIndex)
    requests.set(key, request)
    try {
      return await request
    } catch (error) {
      requests.delete(key)
      throw error
    }
  }

  const ensureObjectTypeForSelectedTile = () => ensureObjectTypeForTile(activeTilesetId, selectedTileIndex)

  const selectObjectAt = ({ x, y }: SelectedCell) => {
    dispatch(setSelectedCell(null))
    const existingObject = findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)
    const objectLayerTile = existingObject ? null : findObjectLayerTileAtCell(draftMap, x, y)
    if (objectLayerTile) {
      void ensureObjectTypeForTile(objectLayerTile.tilesetId, objectLayerTile.tileIndex).then((objectType) => {
        if (!objectType) return
        const nextObject = makeMapObject(crypto.randomUUID(), objectType, x, y)
        setDraftMap((current) => (current ? convertTileToObject(current, nextObject) : current))
        dispatch(setSelectedObjectId(nextObject.id))
      }).catch(() => {})
    } else {
      dispatch(setSelectedObjectId(existingObject?.id ?? null))
    }
    dispatch(setSelectedEventId(null))
    dispatch(setSelectedTileIndex(null))
    setSelectedObjectTypeId(null)
  }

  /** Places the chosen object type or tile. Selects the object in the cell if nothing is chosen. */
  const brushObject = ({ x, y }: SelectedCell) => {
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
  }

  /** Places an event of the chosen type. Selects the event in the cell if none is chosen. */
  const brushEvent = (mapId: number, { x, y }: SelectedCell) => {
    dispatch(setSelectedCell(null))
    if (selectedEventTypeForPlacement) {
      void createEvent(mapId, {
        name: selectedEventTypeForPlacement,
        x,
        y,
        type: selectedEventTypeForPlacement,
        iconTile: null,
        properties: defaultEventProperties(selectedEventTypeForPlacement),
      }).then((createdId) => {
        if (createdId !== null) dispatch(setSelectedEventId(createdId))
      })
      return
    }
    dispatch(setSelectedEventId(findEventAt(events, x, y)?.id ?? null))
  }

  const handleSelectCell = (cell: SelectedCell) => {
    if (activeTab === 'objects') {
      selectObjectAt(cell)
      return
    }
    const isEventsTab = activeTab === 'events'
    dispatch(setSelectedCell(isEventsTab ? null : cell))
    dispatch(setSelectedEventId(isEventsTab ? findEventAt(events, cell.x, cell.y)?.id ?? null : null))
    dispatch(setSelectedObjectId(null))
  }

  const handleBrushCell = (cell: SelectedCell, from: SelectedCell): boolean => {
    if (!draftMap) return false
    if (activeTab === 'objects') {
      brushObject(cell)
      return false
    }
    if (activeTab === 'events') {
      brushEvent(draftMap.id, cell)
      return false
    }
    dispatch(setSelectedCell(cell))
    const tile = brushTile(activeTab, activeTilesetId, selectedTileIndex)
    if (!tile) return false
    setDraftMap((current) => (current ? paintTileLine(current, activeTab, from, cell, tile) : current))
    return true
  }

  /** The eraser and, on the Collision tab, the rectangle change the map at once. Otherwise, the rectangle waits for a tile. */
  const handleAreaEnd = (area: SelectedArea): boolean => {
    if (drawMode === 'area') {
      if (activeTab !== 'collision') return true
      setDraftMap((current) => (current ? paintTiles(current, 'collision', area, SOLID_CELL) : current))
      return false
    }
    if (activeTab === 'events') {
      for (const event of eventsInArea(events, area)) deleteEvent(event)
      dispatch(setSelectedEventId(null))
      return false
    }
    setDraftMap((current) => (current ? eraseAreaOnTab(current, activeTab, objectTypes, area) : current))
    if (activeTab === 'objects') dispatch(setSelectedObjectId(null))
    return false
  }

  const { selectedArea, isAreaDragging, resetArea, handleCellDown, handleCellHover, handleCellUp, handleMapLeave } = useCanvasGestures({
    drawMode,
    onSelectCell: handleSelectCell,
    onBrushCell: handleBrushCell,
    onAreaStart: (cell) => dispatch(setSelectedCell(isTileTab(activeTab) ? cell : null)),
    onAreaEnd: handleAreaEnd,
  })

  useEffect(() => {
    resetArea()
  }, [activeMapId, activeTilesetId, drawMode, resetArea])

  const handleSelectTab = (tab: EditorTab) => {
    dispatch(setActiveTab(tab))
    dispatch(setSelectedCell(null))
    resetArea()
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

  const handlePaintSelectedArea = (tileIndex: number) => {
    if (!selectedArea || !draftMap || !activeTilesetId || !isTileTab(activeTab)) { resetArea(); return }
    if (!getLayerByType(draftMap, activeTab)) return
    setDraftMap(paintTiles(draftMap, activeTab, selectedArea, { tilesetId: activeTilesetId, tileIndex }))
    resetArea()
  }

  const handleEraseSelectedArea = () => {
    if (selectedArea && draftMap && isTileTab(activeTab)) setDraftMap(eraseTiles(draftMap, activeTab, selectedArea))
    resetArea()
  }

  const handleSetTemporaryEntryPoint = (x: number, y: number) => {
    if (!activeMapId || !draftMap) return
    dispatch(setTemporaryEntryPoint({ mapId: activeMapId, x, y }))
    setDraftMap({ ...draftMap, spawnPoint: { x, y } })
    flushDraft()
  }

  const handleClearTemporaryEntryPoint = () => {
    if (!draftMap) return
    dispatch(setTemporaryEntryPoint(null))
    setDraftMap({ ...draftMap, spawnPoint: null })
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

  const handleDeleteEvent = (event: MapEvent) => {
    deleteEvent(event)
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
    contextMenu,
    selectedObjectTypeId,
    setSelectedObjectTypeId,
    objectTypes,
    handleSelectTab,
    handlePaintSelectedArea,
    handleEraseSelectedArea,
    handleAreaSelectionStart: handleCellDown,
    handleAreaSelectionEnd: handleCellUp,
    handleCellHover,
    handleMapLeave,
    handleEraseCell,
    handleCellContextMenu,
    handleCloseContextMenu,
    handleSetTemporaryEntryPoint,
    handleClearTemporaryEntryPoint,
    handleUpdateObject,
    handleDeleteEvent,
  }
}
