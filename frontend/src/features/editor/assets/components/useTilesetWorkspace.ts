import { useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react'
import { useListSourceImagesQuery } from '../../api/editorApi'
import type { ExtractedTile, Tileset, TileType } from '../../model/types'
import {
  moveItemInGroup,
  removeTile,
  renameGroup,
  tilesetKind,
  updateGroupDimension,
  updateGroupSolid,
  updateGroupTileType,
  withObjectType,
  type LayoutItem,
} from './groupEdits'
import type { GroupDraft } from './types'
import { groupsFromTileset, tilesFromTileset } from './tilesetImportUtils'
import { isUploaded } from './uploadedTile'
import { useTilesetDraft } from './useTilesetDraft'

type TilesetWorkspaceOptions = {
  projectId: number
  /** The latest version of the edited tileset. */
  tileset: Tileset | null
  setError: Dispatch<SetStateAction<string | null>>
  onLoad?: (tileset: Tileset | null, tiles: ExtractedTile[]) => void
}

/** Groups, selection and layout of a tileset in the dialogs "Import tiles" and "Edit tileset". Every change is saved. */
export function useTilesetWorkspace({ projectId, tileset, setError, onLoad }: TilesetWorkspaceOptions) {
  const draft = useTilesetDraft({ projectId, tileset, setError })
  const { groups, setGroups, tiles, setTiles, editGroups } = draft
  const { data: sourceImages = [] } = useListSourceImagesQuery(projectId, { skip: !tileset })
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null)
  const [draggedItem, setDraggedItem] = useState<LayoutItem | null>(null)
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? null

  const show = (next: Tileset | null, groupId?: string | null) => {
    const nextTiles = next ? tilesFromTileset(next) : []
    const loadedGroups = next ? groupsFromTileset(next, nextTiles) : []
    const nextGroups = next && tilesetKind(next) === 'object' ? loadedGroups.map(withObjectType) : loadedGroups
    setTiles(nextTiles)
    setGroups(nextGroups)
    setActiveGroupId(nextGroups.find((group) => group.id === groupId)?.id ?? nextGroups[0]?.id ?? null)
    setSelectedTileId(null)
    setDraggedItem(null)
    onLoad?.(next, nextTiles)
  }

  // The dialog can be opened while a save from before is still running. Changes made here are never replaced.
  const showLatest = useEffectEvent(() => {
    if (!tileset || !draft.session.current || draft.session.current.isChanged) return
    if (tiles.every(isUploaded)) show(tileset, activeGroupId)
  })
  useEffect(() => { showLatest() }, [tileset?.updatedAt])

  const isObjectTileset = tileset !== null && tilesetKind(tileset) === 'object'
  const applyObjectType = useEffectEvent(() => setGroups((current) => current.map(withObjectType)))
  useEffect(() => {
    if (isObjectTileset) applyObjectType()
  }, [isObjectTileset])

  useEffect(() => {
    if (!activeGroupId && groups[0]) setActiveGroupId(groups[0].id)
  }, [activeGroupId, groups])

  const deselectTile = (tileId: number) => setSelectedTileId((current) => (current === tileId ? null : current))

  return {
    ...draft,
    tileset,
    /** The original images of the project. */
    sourceImages,
    activeGroup,
    selectedTileId,
    setSelectedTileId,
    deselectTile,
    draggedItem,
    setDraggedItem,
    isObjectTileset,
    /** Starts to edit a tileset, or ends it. What is still waiting for the previous one is sent. */
    load: (next: Tileset | null) => {
      draft.start(next)
      show(next)
    },
    selectGroup: (groupId: string | null) => {
      setActiveGroupId(groupId)
      setSelectedTileId(null)
    },
    /** Adds a group and selects it. It is not saved here if the server has it already. */
    addGroup: (group: GroupDraft, isStored = false) => {
      const change = isStored ? setGroups : editGroups
      change((current: GroupDraft[]) => [...current, group])
      setActiveGroupId(group.id)
      setSelectedTileId(null)
    },
    deleteGroup: (groupId: string) => {
      editGroups((current) => current.filter((group) => group.id !== groupId))
      setActiveGroupId((current) => (current === groupId ? null : current))
      setSelectedTileId(null)
    },
    renameGroup: (groupId: string, name: string) => editGroups((current) => renameGroup(current, groupId, name)),
    updateGroupDimension: (groupId: string, key: 'width' | 'height', value: number) => (
      editGroups((current) => updateGroupDimension(current, groupId, key, value))
    ),
    updateGroupTileType: (groupId: string, tileType: TileType) => editGroups((current) => updateGroupTileType(current, groupId, tileType)),
    updateGroupSolid: (groupId: string, solid: boolean) => editGroups((current) => updateGroupSolid(current, groupId, solid)),
    moveLayoutItem: (source: LayoutItem, target: LayoutItem) => {
      if (activeGroup) editGroups((current) => moveItemInGroup(current, activeGroup.id, source, target))
    },
    removeTile: (tileId: number, groupId = activeGroup?.id) => {
      if (!groupId) return
      editGroups((current) => removeTile(current, groupId, tileId))
      deselectTile(tileId)
    },
  }
}

export type TilesetWorkspace = ReturnType<typeof useTilesetWorkspace>
