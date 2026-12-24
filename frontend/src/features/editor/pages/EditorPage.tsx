import { Box } from '@mui/material'
import { GameOverlay } from '../preview/components/GameOverlay'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { editorTokens } from '../../../app/theme'
import { useLogout } from '../../auth/hooks/useLogout'
import { selectCurrentUser } from '../../auth/model/authSlice'
import {
  clearActiveTileset,
  clearProjectSelection,
  selectActiveGroupId,
  selectActiveTab,
  selectActiveMapId,
  selectActiveProjectId,
  selectActiveTilesetId,
  selectSelectedCell,
  selectSelectedEventId,
  selectSelectedEventTypeForPlacement,
  selectSelectedObjectId,
  selectSelectedTileIndex,
  setActiveGroupId,
  setActiveMapId,
  setActiveTilesetId,
  setActiveTab,
  setSelectedEventTypeForPlacement,
  setSelectedTileIndex,
} from '../model/editorSlice'
import type { DrawMode, EventType, MapEvent, MapGroup, PlayerConfig } from '../model/types'
import {
  useListEventsQuery,
  useListMapGroupsQuery,
  useListMapsQuery,
  useListObjectTypesQuery,
  useListProjectsQuery,
  useListTilesetsQuery,
} from '../api/editorApi'
import { EditorBody } from '../components/EditorBody'
import { EditorDialogs } from '../components/EditorDialogs'
import { EditorTopBar } from '../components/EditorTopBar'
import { MapContextMenu } from '../components/MapContextMenu'
import { useActiveTileset } from '../hooks/useActiveTileset'
import { useEditorDialogs } from '../hooks/useEditorDialogs'
import { useEventSaves } from '../hooks/useEventSaves'
import { useMapAutosave } from '../hooks/useMapAutosave'
import { useMapPainter } from '../hooks/useMapPainter'
import { usePreviewLauncher } from '../hooks/usePreviewLauncher'

const NO_EVENTS: MapEvent[] = []

export function EditorPage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const logout = useLogout()
  const user = useAppSelector(selectCurrentUser)
  const activeProjectId = useAppSelector(selectActiveProjectId)
  const activeMapId = useAppSelector(selectActiveMapId)
  const activeGroupId = useAppSelector(selectActiveGroupId)
  const activeTilesetId = useAppSelector(selectActiveTilesetId)
  const activeTab = useAppSelector(selectActiveTab)
  const selectedTileIndex = useAppSelector(selectSelectedTileIndex)
  const selectedCell = useAppSelector(selectSelectedCell)
  const selectedEventId = useAppSelector(selectSelectedEventId)
  const selectedObjectId = useAppSelector(selectSelectedObjectId)
  const selectedEventTypeForPlacement = useAppSelector(selectSelectedEventTypeForPlacement)

  const [savedPlayerConfig, setSavedPlayerConfig] = useState<PlayerConfig | null>(null)

  const dialogs = useEditorDialogs()

  const projectQuery = useListProjectsQuery()
  const { data: projects = [], isFetching: isFetchingProjects } = projectQuery
  const { data: maps = [], isFetching: isFetchingMaps } = useListMapsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: tilesets = [], isFetching: isFetchingTilesets } = useListTilesetsQuery(activeProjectId as number, { skip: !activeProjectId })
  const {
    data: mapGroups = [] as MapGroup[],
    currentData: loadedMapGroups,
    isError: hasMapGroupsError,
    isFetching: isFetchingMapGroups,
    refetch: refetchMapGroups,
  } = useListMapGroupsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: serverObjectTypes = [] } = useListObjectTypesQuery({ projectId: activeProjectId as number }, { skip: !activeProjectId })
  const { draftMap, saveState, retrySaves, loadState, retryLoad, setDraftMap, flushDraft, finishSaves, resolveConflict, discardDraft, renameMap } = useMapAutosave(activeMapId)
  // Unlike `data`, this contains a change that was just stored while the list is reloaded.
  const { currentData: serverEvents = NO_EVENTS } = useListEventsQuery(activeMapId as number, { skip: !activeMapId })
  const { events, eventSaveState, createEvent, updateEvent, deleteEvent, finishEventSaves, discardEventsOfMap, retryEventSaves } = useEventSaves(serverEvents, selectedEventId)

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null
  const effectivePlayerConfig = savedPlayerConfig ?? activeProject?.playerConfig ?? null
  const activeGroup = mapGroups.find((g) => g.id === activeGroupId) ?? null
  // Every cell of the map gets this list, so it must stay the same while painting.
  const environmentTilesets = useMemo(() => tilesets.filter((t) => t.assetType === 'environment'), [tilesets])
  const sprites = tilesets.filter((t) => t.assetType === 'character')
  const activeTileset = environmentTilesets.find((t) => t.id === activeTilesetId) ?? null
  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null
  const selectedObject = draftMap?.objects.find((o) => o.id === selectedObjectId) ?? null

  const painter = useMapPainter({
    draftMap,
    onUpdateDraftMap: setDraftMap,
    flushDraft,
    events,
    createEvent,
    deleteEvent,
    serverObjectTypes,
    environmentTilesets,
    activeProjectId,
  })

  useEffect(() => {
    setSavedPlayerConfig(null)
  }, [activeProjectId, activeProject?.playerConfig])

  useEffect(() => {
    if (activeGroupId || isFetchingMaps) return
    if (!activeProjectId || maps.length === 0) {
      if (activeProjectId && maps.length === 0) dispatch(setActiveMapId(null))
      return
    }
    if (!activeMapId || !maps.some((m) => m.id === activeMapId)) {
      dispatch(setActiveMapId(maps[0].id))
    }
  }, [activeGroupId, activeMapId, activeProjectId, dispatch, isFetchingMaps, maps])

  useActiveTileset(environmentTilesets, isFetchingTilesets, draftMap)

  useEffect(() => {
    if (activeProjectId && !isFetchingProjects && !activeProject) {
      dispatch(clearProjectSelection())
      navigate('/projects', { replace: true })
    }
  }, [activeProject, activeProjectId, dispatch, isFetchingProjects, navigate])

  const preview = usePreviewLauncher({
    activeMapId,
    mapLoadFailed: loadState === 'failed',
    project: activeProject,
    draftMap,
    sprites,
    environmentTilesets,
    playerConfig: effectivePlayerConfig,
    onPlayerConfigMissing: () => dialogs.open('playerConfig'),
    onTilesetMissing: () => dialogs.open('assetChooser', { assetType: 'environment' }),
  })

  /** Without the editor, a conflict could not be resolved anymore and the changes would be lost. */
  const canLeaveEditor = async () => {
    const isFinished = await finishSaves()
    if (!isFinished) dialogs.open('mapConflict')
    return isFinished
  }

  const handleCloseProject = async () => {
    if (!(await canLeaveEditor())) return
    dispatch(clearProjectSelection())
    navigate('/projects')
  }

  const handleLogout = async () => {
    // Saving needs the token.
    if (!(await canLeaveEditor())) return
    await finishEventSaves()
    logout()
  }

  const handleSelectMap = (mapId: number) => {
    dispatch(setActiveGroupId(null))
    dispatch(setActiveMapId(mapId))
  }

  const handleSelectGroup = (groupId: number) => {
    if (activeGroupId === groupId) {
      dispatch(setActiveGroupId(null))
    } else {
      dispatch(setActiveMapId(null))
      dispatch(setActiveGroupId(groupId))
    }
  }

  return (
    <>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: editorTokens.background.app, fontFamily: 'inherit' }}>
        <EditorTopBar
          user={user}
          hasActiveProject={Boolean(activeProject)}
          hasActiveMap={Boolean(draftMap)}
          playerConfig={effectivePlayerConfig}
          spawnPoint={preview.mapEntryPoint}
          temporaryEntryPoint={preview.mapTemporaryEntryPoint}
          gameRunning={preview.running}
          gamePaused={preview.paused}
          saveState={draftMap || saveState.status !== 'saved' || eventSaveState.isSaving || eventSaveState.failedEventNames.length > 0 ? saveState : null}
          eventSaveState={eventSaveState}
          onRetrySaves={() => {
            retrySaves()
            retryEventSaves()
          }}
          onResolveConflict={() => dialogs.open('mapConflict')}
          onLogout={() => void handleLogout()}
          onOpenCreateProject={() => dialogs.open('createProject')}
          onOpenLoadProject={() => dialogs.open('loadProject')}
          onOpenProjectProperties={() => dialogs.open('projectProperties')}
          onCloseProject={() => void handleCloseProject()}
          onOpenCreateMap={() => dialogs.open('createMap', { groupId: null })}
          onOpenMapProperties={() => { if (draftMap) dialogs.open('mapProperties') }}
          onDeleteMap={() => { if (draftMap) dialogs.open('deleteMap') }}
          onOpenCreateTileset={() => dialogs.open('createTileset')}
          onOpenImportTiles={() => dialogs.open('tileset', { editing: null })}
          onEditExistingTileset={() => dialogs.open('assetChooser', { assetType: 'environment' })}
          onOpenImportSprite={() => dialogs.open('sprite', { editing: null })}
          onEditExistingSprite={() => dialogs.open('assetChooser', { assetType: 'character' })}
          onOpenPlayerConfig={() => dialogs.open('playerConfig')}
        />
        <EditorBody
          activeProject={activeProject}
          maps={maps}
          mapGroups={mapGroups as MapGroup[]}
          canCreateGroup={loadedMapGroups !== undefined}
          mapGroupsFailed={hasMapGroupsError && !isFetchingMapGroups}
          onRetryLoadMapGroups={() => void refetchMapGroups()}
          activeMap={draftMap}
          mapLoadState={loadState}
          onRetryLoadMap={() => void retryLoad()}
          activeGroup={activeGroup}
          tilesets={environmentTilesets}
          activeTileset={activeTileset}
          activeTilesetId={activeTilesetId}
          activeTab={activeTab}
          drawMode={painter.drawMode}
          selectedTileIndex={selectedTileIndex}
          selectedObjectTypeId={painter.selectedObjectTypeId}
          selectedObjectId={selectedObjectId}
          selectedCell={selectedCell}
          selectedArea={painter.selectedArea}
          selectedEvent={selectedEvent}
          selectedObject={selectedObject}
          events={events}
          gameRunning={preview.running}
          gamePaused={preview.paused}
          canPlay={preview.canPlay}
          objectTypes={painter.objectTypes}
          onUpdateEvent={updateEvent}
          onDeleteEvent={painter.handleDeleteEvent}
          onSelectMap={handleSelectMap}
          onSelectGroup={handleSelectGroup}
          onSelectTileset={(tilesetId) => dispatch(tilesetId === null ? clearActiveTileset() : setActiveTilesetId(tilesetId))}
          onAddMap={() => dialogs.open('createMap', { groupId: null })}
          onCreateGroup={() => dialogs.open('createGroup')}
          onAddMapToGroup={(groupId) => dialogs.open('createMap', { groupId })}
          onSelectTab={painter.handleSelectTab}
          onSelectDrawMode={(mode: DrawMode) => painter.setDrawMode(mode)}
          onSelectTile={(tileIndex) => {
            painter.setSelectedObjectTypeId(null)
            dispatch(setSelectedTileIndex(tileIndex))
            if (painter.drawMode === 'area' && painter.selectedArea && tileIndex !== null) {
              painter.handlePaintSelectedArea(tileIndex)
            } else if (painter.drawMode === 'area' && painter.selectedArea && tileIndex === null) {
              painter.handleEraseSelectedArea()
            }
          }}
          onSelectObjectType={(objectTypeId) => {
            painter.setSelectedObjectTypeId(objectTypeId)
            dispatch(setSelectedTileIndex(null))
            dispatch(setActiveTab('objects'))
          }}
          selectedEventTypeForPlacement={selectedEventTypeForPlacement}
          onSelectEventType={(eventType: EventType | null) => dispatch(setSelectedEventTypeForPlacement(eventType))}
          onUpdateObject={painter.handleUpdateObject}
          onEditObjectTile={({ tilesetId, config }) => {
            const tileset = environmentTilesets.find((candidate) => candidate.id === tilesetId)
            if (tileset) dialogs.open('tileset', { editing: tileset, tileIndex: config.visual.tileIndex })
          }}
          spawnPoint={preview.mapEntryPoint}
          temporaryEntryPoint={preview.mapTemporaryEntryPoint}
          onCellMouseDown={painter.handleAreaSelectionStart}
          onCellHover={painter.handleCellHover}
          onMapLeave={painter.handleMapLeave}
          onCellMouseUp={painter.handleAreaSelectionEnd}
          onCellContextMenu={painter.handleCellContextMenu}
          onPlayPause={preview.playPause}
          activeMapId={activeMapId}
          activeGroupId={activeGroupId}
        />
      </Box>

      {preview.game ? (
        <GameOverlay
          key={`${preview.game.playerConfig.spriteId}:${preview.game.playerConfig.mirrorMovements?.leftToRight ?? false}:${preview.game.playerConfig.mirrorMovements?.rightToLeft ?? false}`}
          map={preview.game.map}
          events={events}
          tilesets={environmentTilesets}
          objectTypes={painter.objectTypes}
          sprite={preview.game.sprite}
          spriteImageSrc={preview.game.sprite.imageUrl}
          spawnPoint={preview.game.spawnPoint}
          playerConfig={preview.game.playerConfig}
          paused={preview.paused}
          onClose={preview.stop}
        />
      ) : null}

      {painter.contextMenu ? (
        <MapContextMenu
          menu={painter.contextMenu}
          onClose={painter.handleCloseContextMenu}
          hasTemporaryEntryPoint={preview.mapTemporaryEntryPoint !== null}
          onSetTemporaryEntryPoint={painter.handleSetTemporaryEntryPoint}
          onClearTemporaryEntryPoint={painter.handleClearTemporaryEntryPoint}
          onEraseCell={painter.handleEraseCell}
        />
      ) : null}

      <EditorDialogs
        dialogs={dialogs}
        projectQuery={projectQuery}
        activeProject={activeProject}
        activeProjectId={activeProjectId}
        maps={maps}
        mapGroups={mapGroups}
        draftMap={draftMap}
        tilesets={tilesets}
        environmentTilesets={environmentTilesets}
        sprites={sprites}
        activeTilesetId={activeTilesetId}
        playerConfig={effectivePlayerConfig}
        conflictMap={saveState.status === 'conflict' ? saveState.map : null}
        resolveConflict={resolveConflict}
        renameMap={renameMap}
        onSelectTab={painter.handleSelectTab}
        onMapDeleted={() => {
          if (draftMap) discardEventsOfMap(draftMap.id)
          discardDraft()
        }}
        onPlayerConfigSaved={(config) => {
          setSavedPlayerConfig(config)
          preview.stop()
        }}
      />
    </>
  )
}
