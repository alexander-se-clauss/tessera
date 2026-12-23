import { Box } from '@mui/material'
import { GameOverlay } from '../preview/components/GameOverlay'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { editorTokens } from '../../../app/theme'
import { useLogout } from '../../auth/hooks/useLogout'
import { selectCurrentUser } from '../../auth/model/authSlice'
import {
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
import type { DrawMode, EventType, MapGroup, PlayerConfig } from '../model/types'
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
import { useEditorDialogs } from '../hooks/useEditorDialogs'
import { useMapAutosave } from '../hooks/useMapAutosave'
import { useMapPainter } from '../hooks/useMapPainter'
import { usePreviewLauncher } from '../hooks/usePreviewLauncher'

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

  const { data: projects = [], isLoading: isProjectsLoading } = useListProjectsQuery()
  const { data: maps = [] } = useListMapsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: tilesets = [] } = useListTilesetsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: mapGroups = [] as MapGroup[] } = useListMapGroupsQuery(activeProjectId as number, { skip: !activeProjectId })
  const { data: serverObjectTypes = [] } = useListObjectTypesQuery({ projectId: activeProjectId as number }, { skip: !activeProjectId })
  const { draftMap, saveState, retrySaves, loadState, retryLoad, setDraftMap, flushDraft, finishSaves, discardDraft, renameMap } = useMapAutosave(activeMapId)
  const { data: events = [] } = useListEventsQuery(activeMapId as number, { skip: !activeMapId })

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null
  const effectivePlayerConfig = savedPlayerConfig ?? activeProject?.playerConfig ?? null
  const activeGroup = mapGroups.find((g) => g.id === activeGroupId) ?? null
  const environmentTilesets = tilesets.filter((t) => t.assetType === 'environment')
  const sprites = tilesets.filter((t) => t.assetType === 'character')
  const activeTileset = environmentTilesets.find((t) => t.id === activeTilesetId) ?? null
  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null
  const selectedObject = draftMap?.objects.find((o) => o.id === selectedObjectId) ?? null

  const painter = useMapPainter({
    draftMap,
    onUpdateDraftMap: setDraftMap,
    flushDraft,
    events,
    serverObjectTypes,
    environmentTilesets,
    activeProjectId,
  })

  useEffect(() => {
    setSavedPlayerConfig(null)
  }, [activeProjectId, activeProject?.playerConfig])

  useEffect(() => {
    if (activeGroupId) return
    if (!activeProjectId || maps.length === 0) {
      if (activeProjectId && maps.length === 0) dispatch(setActiveMapId(null))
      return
    }
    if (!activeMapId || !maps.some((m) => m.id === activeMapId)) {
      dispatch(setActiveMapId(maps[0].id))
    }
  }, [activeGroupId, activeMapId, activeProjectId, dispatch, maps])

  useEffect(() => {
    if (!activeProjectId || environmentTilesets.length === 0) {
      if (activeProjectId && environmentTilesets.length === 0) dispatch(setActiveTilesetId(null))
      return
    }
    if (activeTilesetId && environmentTilesets.some((t) => t.id === activeTilesetId)) return
    const usedIds = new Set(
      draftMap?.layers.flatMap((l) => l.tiles.map((t) => t.tilesetId).filter((id): id is number => id !== null)) ?? [],
    )
    const used = environmentTilesets.find((t) => usedIds.has(t.id))
    dispatch(setActiveTilesetId((used ?? environmentTilesets[0]).id))
  }, [activeProjectId, activeTilesetId, dispatch, draftMap, environmentTilesets])

  useEffect(() => {
    if (activeProjectId && !isProjectsLoading && !activeProject) {
      dispatch(clearProjectSelection())
      navigate('/projects', { replace: true })
    }
  }, [activeProject, activeProjectId, dispatch, isProjectsLoading, navigate])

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

  const handleGoToPlayerSprite = () => {
    const spriteId = activeProject?.playerConfig?.spriteId
    if (spriteId) dispatch(setActiveTilesetId(spriteId))
  }

  const handleCloseProject = () => {
    dispatch(clearProjectSelection())
    navigate('/projects')
  }

  const handleLogout = async () => {
    // Saving needs the token.
    await finishSaves()
    logout()
  }

  const handleSelectMap = (mapId: number) => {
    dispatch(setActiveGroupId(null))
    dispatch(setActiveMapId(mapId))
  }

  const handleSelectGroup = (groupId: number) => {
    const group = mapGroups.find((g) => g.id === groupId)
    const groupMaps = maps.filter((m) => m.mapGroupId === groupId)
    if (group?.type === 'area' && groupMaps.length === 1) {
      handleSelectMap(groupMaps[0].id)
      return
    }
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
          saveState={draftMap || saveState.status !== 'saved' ? saveState : null}
          onRetrySaves={retrySaves}
          onLogout={() => void handleLogout()}
          onOpenCreateProject={() => dialogs.open('createProject')}
          onOpenLoadProject={() => dialogs.open('loadProject')}
          onOpenProjectProperties={() => dialogs.open('projectProperties')}
          onCloseProject={handleCloseProject}
          onOpenCreateMap={() => dialogs.open('createMap', { groupId: null })}
          onOpenMapProperties={() => { if (draftMap) dialogs.open('mapProperties') }}
          onDeleteMap={() => { if (draftMap) dialogs.open('deleteMap') }}
          onOpenCreateTileset={() => dialogs.open('createTileset')}
          onOpenImportTiles={() => dialogs.open('tileset', { editing: null })}
          onEditExistingTileset={() => dialogs.open('assetChooser', { assetType: 'environment' })}
          onOpenImportSprite={() => dialogs.open('sprite', { editing: null })}
          onEditExistingSprite={() => dialogs.open('assetChooser', { assetType: 'character' })}
          onOpenPlayerConfig={() => dialogs.open('playerConfig')}
          onGoToPlayerSprite={handleGoToPlayerSprite}
        />
        <EditorBody
          activeProject={activeProject}
          maps={maps}
          mapGroups={mapGroups as MapGroup[]}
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
          hoveredCell={painter.hoveredCell}
          selectedEvent={selectedEvent}
          selectedObject={selectedObject}
          events={events}
          gameRunning={preview.running}
          gamePaused={preview.paused}
          canPlay={preview.canPlay}
          objectTypes={painter.objectTypes}
          onUpdateEvent={painter.handleUpdateEventProperties}
          onDeleteEvent={painter.handleDeleteEvent}
          onSelectMap={handleSelectMap}
          onSelectGroup={handleSelectGroup}
          onSelectTileset={(tilesetId) => dispatch(setActiveTilesetId(tilesetId))}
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
          onSetTemporaryEntryPoint={painter.handleSetTemporaryEntryPoint}
          onEraseCell={painter.handleEraseCell}
        />
      ) : null}

      <EditorDialogs
        dialogs={dialogs}
        projects={projects}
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
        renameMap={renameMap}
        onMapDeleted={discardDraft}
        onPlayerConfigSaved={(config) => {
          setSavedPlayerConfig(config)
          preview.stop()
        }}
      />
    </>
  )
}
