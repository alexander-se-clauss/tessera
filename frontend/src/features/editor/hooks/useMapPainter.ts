import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import {
  selectActiveTab,
  selectActiveTilesetId,
  selectActiveMapId,
  selectSelectedTileIndex,
  setActiveTab,
  setSelectedCell,
  setSelectedEnemyId,
  setSelectedNpcId,
  setSelectedEventId,
  setSelectedEventTypeForPlacement,
  setSelectedObjectId,
  setSelectedTileIndex,
} from '../model/editorSlice'
import type { DrawMode, EditorTab, EnemyType, EntryPoint, EventRequest, GameMap, MapEvent, ObjectType, SelectedArea, SelectedCell, Tileset } from '../model/types'
import { cellArea, eraseObjectAt, eraseObjectsInArea, eraseTiles, paintTileLine, paintTiles } from '../model/mapEdits'
import { eraseAreaOnTab } from '../model/mapTools'
import type { StoryPhase } from '../model/story'
import { findObjectAtCell, getLayerByType } from '../model/utils'
import { useCanvasGestures } from './useCanvasGestures'
import { useEnemyPlacement } from './useEnemyPlacement'
import { useEventPlacement } from './useEventPlacement'
import { useNpcPlacement } from './useNpcPlacement'
import { useObjectPlacement } from './useObjectPlacement'
import { useObjectTypes } from './useObjectTypes'
import { useSpawnPoint } from './useSpawnPoint'

export type UseMapPainterParams = {
  /** As it is in the selected phase. */
  draftMap: GameMap | null
  /** Stores changed placements in that phase. */
  onUpdateDraftMap: React.Dispatch<React.SetStateAction<GameMap | null>>
  /** Changes the map with all phases. */
  onUpdateSharedMap: React.Dispatch<React.SetStateAction<GameMap | null>>
  storyPhases: StoryPhase[]
  /** Null for the built-in phase. */
  phaseId: string | null
  /** Saves the changes of the draft at once. */
  flushDraft: () => void
  events: MapEvent[]
  /** The return routes on the map. They are no events of the map and never changed here. */
  returnWarps: MapEvent[]
  /** Returns the ID of the event, or null if it could not be created. */
  createEvent: (mapId: number, event: EventRequest) => Promise<number | null>
  placeGameStart: (mapId: number, cell: SelectedCell) => void
  /** On any map of the project. */
  gameStart: EntryPoint | null
  deleteEvent: (event: MapEvent) => void
  serverObjectTypes: ObjectType[]
  enemyTypes: EnemyType[]
  sprites: Tileset[]
  environmentTilesets: Tileset[]
  activeProjectId: number | null
}

/** Routes the input of the map area to the tile tools and to the placement of objects, enemies, NPCs, events and the spawn point. */
export function useMapPainter({
  draftMap,
  onUpdateDraftMap: setDraftMap,
  onUpdateSharedMap: setSharedMap,
  storyPhases,
  phaseId,
  flushDraft,
  events,
  returnWarps,
  createEvent,
  placeGameStart,
  gameStart,
  deleteEvent,
  serverObjectTypes,
  enemyTypes,
  sprites,
  environmentTilesets,
  activeProjectId,
}: UseMapPainterParams) {
  const dispatch = useAppDispatch()
  const activeTab = useAppSelector(selectActiveTab)
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const activeMapId = useAppSelector(selectActiveMapId)
  const selectedTileIndex = useAppSelector(selectSelectedTileIndex)

  const [chosenDrawMode, setDrawMode] = useState<DrawMode>('single')
  /** The Collision tab only shows what is solid. The chosen tool is used again on the other tabs. */
  const drawMode = activeTab === 'collision' ? 'select' : chosenDrawMode
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; cellX: number; cellY: number } | null>(null)

  const { objectTypes, ensureObjectType } = useObjectTypes({ serverObjectTypes, environmentTilesets, activeProjectId })
  const { selectedObjectTypeId, setSelectedObjectTypeId, selectObject, dragObject, brushObject, updateObject } = useObjectPlacement({ draftMap, setDraftMap, setSharedMap, storyPhases, objectTypes, ensureObjectType })
  const enemies = useEnemyPlacement({ draftMap, setDraftMap, enemyTypes })
  const npcs = useNpcPlacement({ draftMap, setDraftMap, sprites })
  /** What the tools of the tab place, if it is one with enemies or NPCs. */
  const actors = activeTab === 'enemies' ? enemies : activeTab === 'npcs' ? npcs : null
  const { selectEvent, brushEvent, removeEvent, eraseEventAt, eraseEventsInArea } = useEventPlacement({ events, returnWarps, storyPhases, phaseId, gameStart: gameStart?.mapId === draftMap?.id ? gameStart : null, createEvent, placeGameStart, deleteEvent })
  const { setSpawnPoint, clearSpawnPoint } = useSpawnPoint({ draftMap, setDraftMap, flushDraft })

  /** The old tiles of the object layer are shared. A named phase that removes objects must not remove them everywhere. */
  const erasesObjectTiles = phaseId === null

  const eraseObjectAtCell = (x: number, y: number) => {
    if (!findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)) return
    dispatch(setSelectedObjectId(null))
    setDraftMap((current) => current && eraseObjectAt(current, objectTypes, x, y))
  }

  const handleEraseCell = (x: number, y: number) => {
    if (activeTab === 'collision') return
    if (activeTab === 'events') {
      eraseEventAt({ x, y })
      return
    }
    if (actors) {
      actors.erase(cellArea(x, y))
      return
    }

    if (!draftMap) return

    if (activeTab === 'objects') {
      dispatch(setSelectedCell(null))
      const existingObject = findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)
      if (existingObject) {
        eraseObjectAtCell(x, y)
        return
      }
      if (erasesObjectTiles) setDraftMap((current) => (current ? eraseTiles(current, 'object', cellArea(x, y)) : current))
      return
    }

    if (activeTab !== 'background') return
    dispatch(setSelectedCell({ x, y }))
    setDraftMap((current) => (current ? eraseTiles(current, activeTab, cellArea(x, y)) : current))
  }

  const handleSelectCell = (cell: SelectedCell) => {
    if (activeTab === 'objects') {
      selectObject(cell)
      return
    }
    if (actors) {
      actors.select(cell)
      return
    }
    if (activeTab === 'events') {
      selectEvent(cell)
    } else {
      dispatch(setSelectedCell(cell))
      dispatch(setSelectedEventId(null))
    }
    dispatch(setSelectedObjectId(null))
  }

  const handleDragCell = (cell: SelectedCell) => {
    if (activeTab === 'objects') dragObject(cell)
    else actors?.drag(cell)
  }

  const handleBrushCell = (cell: SelectedCell, from: SelectedCell): boolean => {
    if (!draftMap) return false
    if (activeTab === 'objects') {
      brushObject(cell)
      return false
    }
    if (actors) {
      actors.brush(cell)
      return false
    }
    if (activeTab === 'events') {
      brushEvent(draftMap.id, cell)
      return false
    }
    if (activeTab !== 'background') return false
    dispatch(setSelectedCell(cell))
    if (selectedTileIndex === null || !activeTilesetId) return false
    const tile = { tilesetId: activeTilesetId, tileIndex: selectedTileIndex }
    setDraftMap((current) => (current ? paintTileLine(current, activeTab, from, cell, tile) : current))
    return true
  }

  /** The eraser changes the map at once. The rectangle waits for a tile. */
  const handleAreaEnd = (area: SelectedArea): boolean => {
    if (drawMode === 'area') return true
    if (activeTab === 'collision') return false
    if (activeTab === 'events') {
      eraseEventsInArea(area)
      return false
    }
    if (actors) {
      actors.erase(area)
      return false
    }
    setDraftMap((current) => current && (activeTab === 'objects' && !erasesObjectTiles
      ? eraseObjectsInArea(current, objectTypes, area)
      : eraseAreaOnTab(current, activeTab, objectTypes, area)))
    if (activeTab === 'objects') dispatch(setSelectedObjectId(null))
    return false
  }

  const { selectedArea, isAreaDragging, resetArea, handleCellDown, handleCellHover, handleCellUp, handleCellUse, handleMapLeave } = useCanvasGestures({
    drawMode,
    onSelectCell: handleSelectCell,
    onDragCell: handleDragCell,
    onBrushCell: handleBrushCell,
    onAreaStart: (cell) => dispatch(setSelectedCell(activeTab === 'background' ? cell : null)),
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
    if (tab !== 'enemies') {
      enemies.setChoice(null)
      dispatch(setSelectedEnemyId(null))
    }
    if (tab !== 'npcs') {
      npcs.setChoice(null)
      dispatch(setSelectedNpcId(null))
    }
    if (tab !== 'events') {
      dispatch(setSelectedEventId(null))
      dispatch(setSelectedEventTypeForPlacement(null))
    }
  }

  const handlePaintSelectedArea = (tileIndex: number) => {
    if (!selectedArea || !draftMap || !activeTilesetId || activeTab !== 'background') { resetArea(); return }
    if (!getLayerByType(draftMap, activeTab)) return
    setDraftMap(paintTiles(draftMap, activeTab, selectedArea, { tilesetId: activeTilesetId, tileIndex }))
    resetArea()
  }

  const handleCellContextMenu = (mouseX: number, mouseY: number, cellX: number, cellY: number) => {
    if (activeTab === 'objects' && draftMap) {
      dispatch(setSelectedCell(null))
      eraseObjectAtCell(cellX, cellY)
      return
    }
    if (actors) {
      actors.erase(cellArea(cellX, cellY))
      return
    }
    setContextMenu({ mouseX, mouseY, cellX, cellY })
  }

  /** With the keyboard. Unlike a right-click, it deletes nothing on any tab. */
  const handleOpenCellMenu = (mouseX: number, mouseY: number, cellX: number, cellY: number) => {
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
    handleAreaSelectionStart: handleCellDown,
    handleAreaSelectionEnd: handleCellUp,
    handleCellHover,
    handleMapLeave,
    handleEraseCell,
    handleCellContextMenu,
    handleCellUse,
    handleOpenCellMenu,
    handleCloseContextMenu,
    handleSetTemporaryEntryPoint: setSpawnPoint,
    handleClearTemporaryEntryPoint: clearSpawnPoint,
    handleUpdateObject: updateObject,
    chosenEnemyTypeId: enemies.choice,
    setChosenEnemyTypeId: enemies.setChoice,
    handleUpdateEnemy: enemies.update,
    chosenNpcSpriteId: npcs.choice,
    setChosenNpcSpriteId: npcs.setChoice,
    handleUpdateNpc: npcs.update,
    handleDeleteEvent: removeEvent,
  }
}
