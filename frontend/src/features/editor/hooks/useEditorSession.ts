import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { useLogout } from '../../auth/hooks/useLogout'
import { useListEnemyTypesQuery, useListEventsQuery, useListMapGroupsQuery, useListMapsQuery, useListObjectTypesQuery, useListProjectsQuery } from '../api/editorApi'
import { useListTilesetsQuery } from '../tilesets'
import {
  clearProjectSelection,
  selectActiveGroupId,
  selectActiveMapId,
  selectActiveProjectId,
  selectActiveTilesetId,
  selectSelectedEventId,
  setActiveGroupId,
  setActiveMapId,
  setActiveProjectId,
} from '../model/editorSlice'
import { recordRecentProject } from '../model/recentProjectsSlice'
import type { EnemyType, EntryPoint, GameMap, MapEvent, PlayerConfig, Tileset } from '../model/types'
import { useActiveTileset } from './useActiveTileset'
import { useEventSaves } from './useEventSaves'
import { useLeaveRequest } from './useLeaveRequest'
import { useMapAutosave } from './useMapAutosave'

const NO_EVENTS: MapEvent[] = []

type UseEditorSessionParams = {
  /** Called instead of leaving the project while a map has a conflict. */
  onConflict: () => void
}

const NO_ENEMY_TYPES: EnemyType[] = []
const NO_MAPS: GameMap[] = []
const NO_TILESETS: Tileset[] = []

/** Whether a list is known. A list that could not be loaded must not look like an empty one. */
export type ListState = 'loading' | 'failed' | 'ready'

const listState = (list: unknown[] | undefined, hasFailed: boolean): ListState => (list ? 'ready' : hasFailed ? 'failed' : 'loading')

/**
 * Loads the active project with its open map, and keeps the active project, map and tileset valid.
 * The only place that leaves the editor, because the changes of the map and its events must be saved before.
 */
export function useEditorSession({ onConflict }: UseEditorSessionParams) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const logout = useLogout()
  const activeProjectId = useAppSelector(selectActiveProjectId)
  const activeMapId = useAppSelector(selectActiveMapId)
  const activeGroupId = useAppSelector(selectActiveGroupId)
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const selectedEventId = useAppSelector(selectSelectedEventId)

  /** Used until the project list is loaded again. */
  const [savedPlayerConfig, setSavedPlayerConfig] = useState<PlayerConfig | null>(null)

  const projectQuery = useListProjectsQuery()
  const { data: projects = [], isFetching: isFetchingProjects } = projectQuery
  // Unlike `data`, this is never the list of the previous project.
  const { currentData: loadedMaps, isError: hasMapsError, isFetching: isFetchingMaps, refetch: retryLoadMaps } = useListMapsQuery(activeProjectId as number, { skip: !activeProjectId })
  const maps = loadedMaps ?? NO_MAPS
  const mapListState = listState(loadedMaps, hasMapsError && !isFetchingMaps)
  const { currentData: loadedTilesets, isError: hasTilesetsError, isFetching: isFetchingTilesets, refetch: retryLoadTilesets } = useListTilesetsQuery(activeProjectId as number, { skip: !activeProjectId })
  const tilesets = loadedTilesets ?? NO_TILESETS
  const {
    data: mapGroups = [],
    currentData: loadedMapGroups,
    isError: hasMapGroupsError,
    isFetching: isFetchingMapGroups,
    refetch: retryLoadMapGroups,
  } = useListMapGroupsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: serverObjectTypes = [] } = useListObjectTypesQuery({ projectId: activeProjectId as number }, { skip: !activeProjectId })
  const { currentData: loadedEnemyTypes, isError: hasEnemyTypesError, isFetching: isFetchingEnemyTypes, refetch: retryLoadEnemyTypes } = useListEnemyTypesQuery(activeProjectId as number, { skip: !activeProjectId })
  const { draftMap, saveState, retrySaves, loadState, retryLoad, setDraftMap, flushDraft, saveAndFindConflict, hasPendingMaps, discardMaps, resolveConflict, discardDraft, renameMap } = useMapAutosave(activeMapId)
  // Unlike `data`, this contains a change that was just stored while the list is reloaded.
  const { currentData: loadedEvents } = useListEventsQuery(activeMapId as number, { skip: !activeMapId })
  const serverEvents = loadedEvents ?? NO_EVENTS
  const { events, withUnsavedChanges, gameStartEdit, saveGameStart, discardGameStart, eventSaveState, createEvent, updateEvent, deleteEvent, finishEventSaves, hasPendingEvents, discardEvents, retryEventSaves } = useEventSaves(serverEvents, selectedEventId)

  const storedProject = projects.find((project) => project.id === activeProjectId) ?? null
  /** With a Game Start that is not stored yet. */
  const activeProject = useMemo(
    () => (storedProject && gameStartEdit?.projectId === storedProject.id ? { ...storedProject, entryPoint: gameStartEdit.entryPoint } : storedProject),
    [gameStartEdit, storedProject],
  )
  // Every cell of the map gets this list, so it must stay the same while painting.
  const environmentTilesets = useMemo(() => tilesets.filter((tileset) => tileset.assetType === 'environment'), [tilesets])
  const sprites = useMemo(() => tilesets.filter((tileset) => tileset.assetType === 'character'), [tilesets])
  const hasEventChanges = eventSaveState.isSaving || eventSaveState.failedEventNames.length > 0

  useEffect(() => {
    setSavedPlayerConfig(null)
  }, [activeProjectId, activeProject?.playerConfig])

  useEffect(() => {
    if (activeGroupId || isFetchingMaps || !loadedMaps) return
    if (maps.length === 0) {
      dispatch(setActiveMapId(null))
      return
    }
    if (!activeMapId || !maps.some((map) => map.id === activeMapId)) {
      dispatch(setActiveMapId(maps[0].id))
    }
  }, [activeGroupId, activeMapId, dispatch, isFetchingMaps, loadedMaps, maps])

  useActiveTileset(environmentTilesets, isFetchingTilesets, draftMap)

  useEffect(() => {
    if (activeProjectId && !isFetchingProjects && !activeProject) {
      dispatch(clearProjectSelection())
      navigate('/projects', { replace: true })
    }
  }, [activeProject, activeProjectId, dispatch, isFetchingProjects, navigate])

  const { leaveRequest, leaveEditor } = useLeaveRequest({
    hasPendingChanges: () => hasPendingMaps() || hasPendingEvents(),
    save: async () => {
      // Without the editor, a conflict could not be resolved anymore.
      if (await saveAndFindConflict()) return 'conflict'
      await finishEventSaves()
      return 'done'
    },
    discard: () => {
      discardMaps()
      discardEvents()
    },
    onConflict,
  })

  const closeProject = () => leaveEditor(() => {
    dispatch(clearProjectSelection())
    navigate('/projects')
  })

  // Saving needs the token.
  const logOut = () => leaveEditor(logout)

  /** Opens another project in the editor. Other failed saves are repeated and reported there. */
  const openProject = async (id: number, name: string) => {
    if (await saveAndFindConflict()) {
      onConflict()
      return
    }
    dispatch(setActiveProjectId(id))
    dispatch(recordRecentProject({ id, name }))
  }

  const openMap = (mapId: number) => {
    dispatch(setActiveGroupId(null))
    dispatch(setActiveMapId(mapId))
  }

  /** Closes the group if it is open already. */
  const toggleGroup = (groupId: number) => {
    if (activeGroupId === groupId) {
      dispatch(setActiveGroupId(null))
    } else {
      dispatch(setActiveMapId(null))
      dispatch(setActiveGroupId(groupId))
    }
  }

  return {
    // Project
    projectQuery,
    activeProjectId,
    activeProject,
    playerConfig: savedPlayerConfig ?? activeProject?.playerConfig ?? null,
    setSavedPlayerConfig,
    openProject,
    closeProject,
    logOut,
    /** Set while the user has to decide whether to leave without saving. */
    leaveRequest,

    // Maps and groups
    maps,
    mapListState,
    retryLoadMaps,
    mapGroups,
    canCreateGroup: loadedMapGroups !== undefined,
    mapGroupsFailed: hasMapGroupsError && !isFetchingMapGroups,
    retryLoadMapGroups,
    activeMapId,
    activeGroupId,
    activeGroup: mapGroups.find((group) => group.id === activeGroupId) ?? null,
    openMap,
    toggleGroup,

    // Tilesets, object types and enemy types
    tilesets,
    tilesetListState: listState(loadedTilesets, hasTilesetsError && !isFetchingTilesets),
    retryLoadTilesets,
    environmentTilesets,
    sprites,
    activeTilesetId,
    activeTileset: environmentTilesets.find((tileset) => tileset.id === activeTilesetId) ?? null,
    serverObjectTypes,
    enemyTypes: loadedEnemyTypes ?? NO_ENEMY_TYPES,
    enemyTypeListState: listState(loadedEnemyTypes, hasEnemyTypesError && !isFetchingEnemyTypes),
    retryLoadEnemyTypes,

    // Open map
    draftMap,
    mapLoadState: loadState,
    retryLoadMap: retryLoad,
    setDraftMap,
    flushDraft,
    renameMap,
    /** Drops all changes of the open map, because it was deleted. */
    discardOpenMap: () => {
      if (draftMap) discardEvents(draftMap.id)
      discardDraft()
    },
    events,
    areEventsLoaded: loadedEvents !== undefined,
    withUnsavedEventChanges: withUnsavedChanges,
    createEvent,
    updateEvent,
    deleteEvent,
    /** Null removes it. */
    updateGameStart: (entryPoint: EntryPoint | null) => { if (activeProject) saveGameStart(activeProject.id, entryPoint) },
    discardGameStart,

    // Saving
    /** Null while there is nothing to report. */
    saveState: draftMap || saveState.status !== 'saved' || hasEventChanges ? saveState : null,
    eventSaveState,
    retrySaves: () => {
      retrySaves()
      retryEventSaves()
    },
    conflictMap: saveState.status === 'conflict' ? saveState.map : null,
    resolveConflict,
  }
}
