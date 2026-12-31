import { useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react'
import { useListSourceImagesQuery } from '../../tilesets'
import { tilesetKind } from '../../model/tilesetKind'
import type { Tileset, TileType } from '../../model/types'
import {
  createGroupDraft,
  moveItemInGroup,
  removeTile,
  renameGroup,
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
  /** The groups and tiles were replaced. */
  onLoad: () => void
}

/** Groups, selection and layout of a tileset in the tileset dialog. Every change is saved. */
export function useTilesetWorkspace({ projectId, tileset, setError, onLoad }: TilesetWorkspaceOptions) {
  const draft = useTilesetDraft({ projectId, tileset, setError })
  const { groups, setGroups, tiles, setTiles, editGroups } = draft
  const { data: sourceImages = [] } = useListSourceImagesQuery(projectId, { skip: !tileset })
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null)
  const [draggedItem, setDraggedItem] = useState<LayoutItem | null>(null)
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? null

  const show = (next: Tileset | null, groupId?: string | null, tileIndex?: number) => {
    const nextTiles = next ? tilesFromTileset(next) : []
    const loadedGroups = next ? groupsFromTileset(next, nextTiles) : []
    const nextGroups = next && tilesetKind(next) === 'object' ? loadedGroups.map(withObjectType) : loadedGroups
    setTiles(nextTiles)
    setGroups(nextGroups)
    const tileId = nextTiles.find((tile) => tile.index === tileIndex)?.id ?? null
    const candidates = nextGroups.filter((group) => tileIndex === undefined || group.tileRefs.some((ref) => ref.tileId === tileId))
    const nextGroup = candidates.find((group) => group.id === groupId) ?? candidates[0] ?? nextGroups[0]
    setActiveGroupId(nextGroup?.id ?? null)
    setSelectedTileId(candidates.length ? tileId : null)
    setDraggedItem(null)
    onLoad()
  }

  // The dialog can be opened while a save from before is still running. Changes made here are never replaced.
  const showLatest = useEffectEvent(() => {
    if (!tileset || !draft.persistence.isUntouched) return
    if (tiles.every(isUploaded)) show(tileset, activeGroupId, tiles.find((tile) => tile.id === selectedTileId)?.index)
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
    /** Starts to edit a tileset, with a tile selected if it is given, or ends it. What is still waiting for the previous one is sent. */
    load: (next: Tileset | null, tileIndex?: number) => {
      draft.start(next)
      show(next, null, tileIndex)
    },
    selectGroup: (groupId: string | null) => {
      setActiveGroupId(groupId)
      setSelectedTileId(null)
    },
    /** An empty group with a free name, which is not added yet. */
    createGroup: (width: number, height: number) => (
      createGroupDraft(crypto.randomUUID(), `Group ${groups.length + 1}`, isObjectTileset ? 'object' : 'floor', width, height)
    ),
    /** Adds a group and selects it. */
    addGroup: (group: GroupDraft) => {
      editGroups((current) => [...current, group])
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
