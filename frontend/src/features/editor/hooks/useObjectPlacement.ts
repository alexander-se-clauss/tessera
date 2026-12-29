import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import {
  selectActiveTilesetId,
  selectSelectedTileIndex,
  setSelectedCell,
  setSelectedEventId,
  setSelectedObjectId,
  setSelectedTileIndex,
} from '../model/editorSlice'
import { makeMapObject, moveObject, placeObject } from '../model/mapEdits'
import { convertTileInAllPhases } from '../model/phases'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapObject, ObjectType, SelectedCell } from '../model/types'
import { findObjectAtCell, getLayerByType, getTileAt } from '../model/utils'
import { useSameView } from './useSameView'

type UseObjectPlacementParams = {
  draftMap: GameMap | null
  /** Must ignore changes after another map was opened, because creating an object type takes time. */
  setDraftMap: Dispatch<SetStateAction<GameMap | null>>
  /** Changes all phases. The tiles of the object layer are shared. */
  setSharedMap: Dispatch<SetStateAction<GameMap | null>>
  storyPhases: StoryPhase[]
  objectTypes: ObjectType[]
  ensureObjectType: (tilesetId: number | null, tileIndex: number | null) => Promise<ObjectType | null>
}

/** Places, selects and changes the objects of the draft. */
export function useObjectPlacement({ draftMap, setDraftMap, setSharedMap, storyPhases, objectTypes, ensureObjectType }: UseObjectPlacementParams) {
  const dispatch = useAppDispatch()
  const watchView = useSameView()
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const selectedTileIndex = useAppSelector(selectSelectedTileIndex)
  const [selectedObjectTypeId, setSelectedObjectTypeId] = useState<string | null>(null)

  /** The selected object, and the pressed cell relative to its upper left one. */
  const draggedRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null)

  const findObjectAt = ({ x, y }: SelectedCell) => findObjectAtCell(draftMap?.objects ?? [], objectTypes, x, y)

  const place = (objectType: ObjectType, { x, y }: SelectedCell) => {
    const object = makeMapObject(crypto.randomUUID(), objectType, x, y)
    setDraftMap((current) => (current ? placeObject(current, object) : current))
    return object
  }

  const selectPlaced = (object: MapObject) => {
    dispatch(setSelectedObjectId(object.id))
    dispatch(setSelectedCell(null))
  }

  /** Selects the object in the cell. It can be dragged from there. Turns a tile of the object layer into an object first. */
  const selectObject = (cell: SelectedCell) => {
    dispatch(setSelectedCell(null))
    const existingObject = findObjectAt(cell)
    draggedRef.current = existingObject && { id: existingObject.id, offsetX: cell.x - existingObject.x, offsetY: cell.y - existingObject.y }
    const tile = existingObject ? null : getTileAt(getLayerByType(draftMap, 'object'), cell.x, cell.y)
    if (tile) {
      const isSameView = watchView()
      void ensureObjectType(tile.tilesetId, tile.tileIndex).then((objectType) => {
        if (!objectType) return
        const object = makeMapObject(crypto.randomUUID(), objectType, cell.x, cell.y)
        setSharedMap((current) => (current ? convertTileInAllPhases(current, storyPhases, object) : current))
        if (isSameView()) dispatch(setSelectedObjectId(object.id))
      }).catch(() => {})
    } else {
      dispatch(setSelectedObjectId(existingObject?.id ?? null))
    }
    dispatch(setSelectedEventId(null))
    dispatch(setSelectedTileIndex(null))
    setSelectedObjectTypeId(null)
  }

  const dragObject = ({ x, y }: SelectedCell) => {
    const dragged = draggedRef.current
    if (!dragged) return
    setDraftMap((current) => current && moveObject(current, objectTypes, dragged.id, { x: x - dragged.offsetX, y: y - dragged.offsetY }))
  }

  /** Places the chosen object type or tile. Selects the object in the cell if nothing is chosen. */
  const brushObject = (cell: SelectedCell) => {
    dispatch(setSelectedCell(null))
    const chosenType = selectedObjectTypeId
      ? objectTypes.find((objectType) => String(objectType.id) === String(selectedObjectTypeId))
      : undefined
    if (chosenType) {
      selectPlaced(place(chosenType, cell))
    } else if (selectedTileIndex != null) {
      const isSameView = watchView()
      void ensureObjectType(activeTilesetId, selectedTileIndex).then((objectType) => {
        if (!objectType) return
        const object = place(objectType, cell)
        if (!isSameView()) return
        selectPlaced(object)
        setSelectedObjectTypeId(objectType.id)
        dispatch(setSelectedTileIndex(null))
      }).catch(() => {})
    } else {
      dispatch(setSelectedObjectId(findObjectAt(cell)?.id ?? null))
    }
  }

  const updateObject = useCallback((objectId: string, updates: Partial<MapObject>) => {
    setDraftMap((current) => (current ? {
      ...current,
      objects: (current.objects ?? []).map((object) => (object.id === objectId ? { ...object, ...updates } : object)),
    } : current))
  }, [setDraftMap])

  return { selectedObjectTypeId, setSelectedObjectTypeId, selectObject, dragObject, brushObject, updateObject }
}
