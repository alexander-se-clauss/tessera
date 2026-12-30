import { Box } from '@mui/material'
import { skipToken } from '@reduxjs/toolkit/query'
import { useMemo } from 'react'
import { useListAudioClipsQuery } from '../audio'
import { enemyLooks } from '../enemies'
import { newAfterBattleRequest, newMessageRequest } from '../model/placement'
import { npcLooks } from '../npcs'
import { type EnemyObstacle, findBlockedEnemies } from '../model/enemies'
import type { AudioClip } from '../model/audioClips'
import { emptyEquipment } from '../model/equipment'
import { emptyStory } from '../model/story'
import type { HudSettings } from '../model/hudSettings'
import { tilesetToSpriteDefinition } from '../model/sprite'
import type { FlowProblem } from '../preview/gameFlow'
import { GameOverlay } from '../preview/components/GameOverlay'
import { useAppDispatch, useAppSelector } from '../../../app/hooks'
import { editorTokens } from '../../../app/theme'
import { selectCurrentUser } from '../../auth/model/authSlice'
import {
  clearActiveTileset,
  GAME_START_SELECTION,
  selectActiveTab,
  selectSelectedCell,
  selectSelectedEnemyId,
  selectSelectedEventId,
  selectSelectedEventTypeForPlacement,
  selectSelectedNpcId,
  selectSelectedObjectId,
  selectSelectedTileIndex,
  setActivePhaseId,
  setActiveTilesetId,
  setActiveTab,
  setSelectedEventId,
  setSelectedEventTypeForPlacement,
  setSelectedNpcId,
  setSelectedObjectId,
  setSelectedTileIndex,
} from '../model/editorSlice'
import type { DrawMode, EventTool } from '../model/types'
import { EditorBody } from '../components/EditorBody'
import { EditorDialogs } from '../components/EditorDialogs'
import { EditorTopBar } from '../components/EditorTopBar'
import { HudArtContext } from '../components/hudArt'
import { MapContextMenu } from '../components/MapContextMenu'
import { useHudIconImages } from '../components/player-menu/useHudIconImages'
import { useEditorDialogs } from '../hooks/useEditorDialogs'
import { useEditorSession } from '../hooks/useEditorSession'
import { useHasBrokenItems } from '../hooks/useHasBrokenItems'
import { useMapPainter } from '../hooks/useMapPainter'
import { useReturnWarps } from '../hooks/useReturnWarps'
import { usePhaseMap } from '../hooks/usePhaseMap'
import { usePreviewLauncher } from '../hooks/usePreviewLauncher'

const NO_HUD_SETTINGS: HudSettings = {}
const NO_CLIPS: AudioClip[] = []
const NO_OBSTACLES: ReadonlyMap<string, EnemyObstacle> = new Map()

/** Connects the session, the map painter, the preview and the dialogs. */
export function EditorPage() {
  const dispatch = useAppDispatch()
  const user = useAppSelector(selectCurrentUser)
  const activeTab = useAppSelector(selectActiveTab)
  const selectedTileIndex = useAppSelector(selectSelectedTileIndex)
  const selectedCell = useAppSelector(selectSelectedCell)
  const selectedEventId = useAppSelector(selectSelectedEventId)
  const selectedObjectId = useAppSelector(selectSelectedObjectId)
  const selectedEnemyId = useAppSelector(selectSelectedEnemyId)
  const selectedNpcId = useAppSelector(selectSelectedNpcId)
  const selectedEventTypeForPlacement = useAppSelector(selectSelectedEventTypeForPlacement)

  const dialogs = useEditorDialogs()
  const session = useEditorSession({ onConflict: () => dialogs.open('mapConflict') })
  const { activeProject, activeProjectId, draftMap, enemyTypes, environmentTilesets, events, playerConfig, sprites } = session

  const storyPhases = activeProject?.story.phases ?? emptyStory.phases
  /** What the map area and the inspector show. The game, the checks and the dialogs use the draft, which is the built-in phase. */
  const { phase, phaseMap, setPhaseMap, revert, blockedEdit } = usePhaseMap({ draftMap, setDraftMap: session.setDraftMap, storyPhases })

  const { data: audioClips = NO_CLIPS } = useListAudioClipsQuery(activeProjectId ?? skipToken)

  const returnWarps = useReturnWarps({
    mapId: activeTab === 'events' ? session.activeMapId : null,
    maps: session.maps,
    events,
    withUnsavedChanges: session.withUnsavedEventChanges,
  })

  const painter = useMapPainter({
    draftMap: phaseMap,
    onUpdateDraftMap: setPhaseMap,
    onUpdateSharedMap: session.setDraftMap,
    storyPhases,
    phaseId: phase?.id ?? null,
    flushDraft: session.flushDraft,
    events,
    returnWarps,
    createEvent: session.createEvent,
    placeGameStart: (mapId, { x, y }) => session.updateGameStart({ mapId, x, y, facing: activeProject?.entryPoint?.facing ?? 'down' }),
    gameStart: activeProject?.entryPoint ?? null,
    deleteEvent: session.deleteEvent,
    serverObjectTypes: session.serverObjectTypes,
    enemyTypes,
    sprites,
    environmentTilesets,
    activeProjectId,
  })
  const { objectTypes } = painter

  const looks = useMemo(() => enemyLooks(enemyTypes, sprites), [enemyTypes, sprites])
  const looksOfNpcs = useMemo(() => npcLooks(sprites), [sprites])
  const obstacles = useMemo(
    () => (activeTab === 'enemies' && phaseMap ? findBlockedEnemies(phaseMap, enemyTypes, objectTypes, environmentTilesets) : NO_OBSTACLES),
    [activeTab, phaseMap, enemyTypes, environmentTilesets, objectTypes],
  )

  const preview = usePreviewLauncher({
    mapListState: session.mapListState,
    maps: session.maps,
    activeMapId: session.activeMapId,
    mapLoadFailed: session.mapLoadState === 'failed',
    project: activeProject,
    draftMap,
    sprites,
    environmentTilesets,
    playerConfig,
    onPlayerConfigMissing: () => dialogs.open('playerConfig', { startsPreview: true }),
    onTilesetMissing: () => dialogs.open('assetChooser', { assetType: 'environment' }),
  })

  /** Opens the map and selects the event, object or NPC. Without one, it is Game Start. A named phase may have removed the object. */
  const showProblem = ({ mapId, eventId, objectId, npc }: NonNullable<FlowProblem['place']>) => {
    if (mapId !== session.activeMapId) session.openMap(mapId)
    if (objectId) dispatch(setActivePhaseId(null))
    if (npc) {
      dispatch(setActivePhaseId(npc.phaseId))
      painter.handleSelectTab('npcs')
      dispatch(setSelectedNpcId(npc.id))
      return
    }
    painter.handleSelectTab(objectId ? 'objects' : 'events')
    dispatch(objectId ? setSelectedObjectId(objectId) : setSelectedEventId(eventId ?? GAME_START_SELECTION))
  }

  /** Selects Game Start on its map, or its tool if it still has to be placed. */
  const editGameStart = () => {
    const mapId = activeProject?.entryPoint?.mapId
    if (session.maps.some(({ id }) => id === mapId)) {
      showProblem({ mapId: mapId! })
      return
    }
    painter.handleSelectTab('events')
    painter.setDrawMode('single')
    dispatch(setSelectedEventId(null))
    dispatch(setSelectedEventTypeForPlacement('game_start'))
  }

  const spriteDefinitions = useMemo(() => sprites.map(tilesetToSpriteDefinition), [sprites])
  const hudArt = useHudIconImages(activeProject?.hudSettings ?? NO_HUD_SETTINGS, spriteDefinitions)

  const hasBrokenItems = useHasBrokenItems(activeProject, playerConfig, sprites)

  return (
    <HudArtContext value={hudArt}>
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: editorTokens.background.app, fontFamily: 'inherit' }}>
        <EditorTopBar
          user={user}
          hasActiveProject={Boolean(activeProject)}
          hasActiveMap={Boolean(draftMap)}
          playerConfig={playerConfig}
          hasBrokenItems={hasBrokenItems}
          spawnPoint={preview.mapEntryPoint}
          temporaryEntryPoint={preview.mapTemporaryEntryPoint}
          gameRunning={preview.running}
          gamePaused={preview.paused}
          saveState={session.saveState}
          eventSaveState={session.eventSaveState}
          onRetrySaves={session.retrySaves}
          onResolveConflict={() => dialogs.open('mapConflict')}
          onLogout={() => void session.logOut()}
          onOpenCreateProject={() => dialogs.open('createProject')}
          onOpenLoadProject={() => dialogs.open('loadProject')}
          onOpenProjectProperties={() => dialogs.open('projectProperties')}
          onOpenSounds={() => dialogs.open('sounds')}
          onOpenStory={() => dialogs.open('story')}
          onCloseProject={() => void session.closeProject()}
          onOpenCreateMap={() => dialogs.open('createMap', { groupId: null })}
          onOpenMapProperties={() => { if (draftMap) dialogs.open('mapProperties') }}
          onDeleteMap={() => { if (draftMap) dialogs.open('deleteMap') }}
          onOpenCreateTileset={() => dialogs.open('createTileset', {})}
          onOpenImportTiles={() => dialogs.open('tileset', { editing: null })}
          onEditExistingTileset={() => dialogs.open('assetChooser', { assetType: 'environment' })}
          onOpenImportSprite={() => dialogs.open('sprite', { editing: null })}
          onEditExistingSprite={() => dialogs.open('assetChooser', { assetType: 'character' })}
          onOpenAudioLibrary={() => dialogs.open('audioLibrary')}
          onOpenPlayerConfig={() => dialogs.open('playerConfig', { startsPreview: false })}
          onOpenPlayerMenu={() => dialogs.open('playerMenu')}
          onOpenEnemies={() => dialogs.open('enemies', {})}
        />
        <EditorBody
          activeProject={activeProject}
          maps={session.maps}
          mapListState={session.mapListState}
          onRetryLoadMaps={() => void session.retryLoadMaps()}
          mapGroups={session.mapGroups}
          canCreateGroup={session.canCreateGroup}
          mapGroupsFailed={session.mapGroupsFailed}
          onRetryLoadMapGroups={() => void session.retryLoadMapGroups()}
          activeMap={phaseMap}
          storyPhases={storyPhases}
          phaseId={phase?.id ?? null}
          phaseEditing={phase && draftMap && { phase, phases: storyPhases, map: draftMap, onRevert: revert }}
          onSelectPhase={(phaseId) => dispatch(setActivePhaseId(phaseId))}
          blockedEdit={blockedEdit}
          mapLoadState={session.mapLoadState}
          onRetryLoadMap={() => void session.retryLoadMap()}
          activeGroup={session.activeGroup}
          tilesets={environmentTilesets}
          sprites={sprites}
          tilesetListState={session.tilesetListState}
          paletteActions={{
            onRetryLoadTilesets: () => void session.retryLoadTilesets(),
            onCreateTileset: (type) => dialogs.open('createTileset', { type }),
            onImportTiles: () => dialogs.open('tileset', { editing: null }),
          }}
          activeTileset={session.activeTileset}
          activeTilesetId={session.activeTilesetId}
          activeTab={activeTab}
          drawMode={painter.drawMode}
          selectedTileIndex={selectedTileIndex}
          selectedObjectTypeId={painter.selectedObjectTypeId}
          selectedObjectId={selectedObjectId}
          selectedCell={selectedCell}
          selectedArea={painter.selectedArea}
          selectedEvent={events.find((event) => event.id === selectedEventId) ?? null}
          selectedObject={phaseMap?.objects.find((object) => object.id === selectedObjectId) ?? null}
          events={events}
          returnWarps={returnWarps}
          selectedReturnWarp={returnWarps.find((route) => route.id === selectedEventId) ?? null}
          onSelectEvent={(eventId) => dispatch(setSelectedEventId(eventId))}
          gameRunning={preview.running}
          gamePaused={preview.paused}
          playBlockedReason={preview.blockedReason}
          playMessage={preview.message}
          objectTypes={painter.objectTypes}
          enemies={{
            enemyTypes,
            listState: session.enemyTypeListState,
            looks,
            obstacles,
            chosenEnemyTypeId: painter.chosenEnemyTypeId,
            selectedEnemy: phaseMap?.enemies.find((enemy) => enemy.id === selectedEnemyId) ?? null,
            projectSounds: activeProject?.sounds ?? {},
            areEventsLoaded: session.areEventsLoaded,
            onCreateAfterBattle: async () => {
              if (!draftMap) return
              const eventId = await session.createEvent(draftMap.id, newAfterBattleRequest(draftMap, events))
              if (eventId !== null) showProblem({ mapId: draftMap.id, eventId })
            },
            onOpenEvent: ({ id, mapId }) => showProblem({ mapId, eventId: id }),
            onChoose: (enemyTypeId) => {
              painter.setChosenEnemyTypeId(enemyTypeId)
              painter.setDrawMode('single')
            },
            onUpdate: painter.handleUpdateEnemy,
            onConfigure: (enemyTypeId) => dialogs.open('enemies', { enemyTypeId }),
            onRetryLoad: () => void session.retryLoadEnemyTypes(),
          }}
          npcs={{
            listState: session.tilesetListState,
            looks: looksOfNpcs,
            chosenSpriteId: painter.chosenNpcSpriteId,
            selectedNpc: phaseMap?.npcs.find((npc) => npc.id === selectedNpcId) ?? null,
            onChoose: (spriteId) => {
              painter.setChosenNpcSpriteId(spriteId)
              painter.setDrawMode('single')
            },
            areEventsLoaded: session.areEventsLoaded,
            onUpdate: painter.handleUpdateNpc,
            onCreateMessage: async (npc, copied) => (draftMap ? session.createEvent(draftMap.id, newMessageRequest(npc, copied, phase !== null)) : null),
            onImportSprite: () => dialogs.open('sprite', { editing: null }),
            onRetryLoad: () => void session.retryLoadTilesets(),
          }}
          onUpdateEvent={session.updateEvent}
          onUpdateGameStart={session.updateGameStart}
          isGameStartSelected={selectedEventId === GAME_START_SELECTION || selectedEventTypeForPlacement === 'game_start'}
          startPositions={activeProject && {
            maps: session.maps, gameStart: activeProject.entryPoint, testPosition: preview.mapTemporaryEntryPoint,
            onClearTestPosition: painter.handleClearTemporaryEntryPoint, onEditGameStart: editGameStart,
          }}
          gameFlow={{
            areMapsLoaded: session.mapListState === 'ready',
            playerBoxes: playerConfig ?? null,
            activeMap: draftMap,
            onShow: showProblem,
          }}
          onDeleteEvent={painter.handleDeleteEvent}
          onSelectMap={session.openMap}
          onSelectGroup={session.toggleGroup}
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
            }
          }}
          onSelectObjectType={(objectTypeId) => {
            painter.setSelectedObjectTypeId(objectTypeId)
            dispatch(setSelectedTileIndex(null))
            dispatch(setActiveTab('objects'))
          }}
          selectedEventTypeForPlacement={selectedEventTypeForPlacement}
          onSelectEventType={(eventType: EventTool | null) => {
            dispatch(setSelectedEventTypeForPlacement(eventType))
            // The inspector shows Game Start instead of the selection, or no longer shows it.
            if (eventType === 'game_start' || selectedEventId === GAME_START_SELECTION) dispatch(setSelectedEventId(null))
          }}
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
          keyboard={{ onUseCell: painter.handleCellUse, onOpenCellMenu: painter.handleOpenCellMenu }}
          onPlayPause={preview.playPause}
          activeMapId={session.activeMapId}
          activeGroupId={session.activeGroupId}
        />
      </Box>

      {preview.game ? (
        <GameOverlay
          key={preview.game.playerConfig.spriteId}
          map={preview.game.map}
          events={events}
          tilesets={environmentTilesets}
          objectTypes={painter.objectTypes}
          mapGroups={session.mapGroups}
          maps={session.maps}
          storyPhases={storyPhases}
          sprite={preview.game.sprite}
          sprites={spriteDefinitions}
          enemyTypes={enemyTypes}
          equipment={activeProject?.equipment ?? emptyEquipment}
          hudSettings={activeProject?.hudSettings ?? null}
          audioClips={audioClips}
          sounds={activeProject?.sounds ?? {}}
          spriteImageSrc={preview.game.sprite.imageUrl}
          projectStart={preview.projectStart}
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
          onEraseCell={activeTab === 'collision' ? null : painter.handleEraseCell}
        />
      ) : null}

      <EditorDialogs
        dialogs={dialogs}
        projectQuery={session.projectQuery}
        activeProject={activeProject}
        activeProjectId={activeProjectId}
        maps={session.maps}
        mapGroups={session.mapGroups}
        draftMap={draftMap}
        tilesets={session.tilesets}
        environmentTilesets={environmentTilesets}
        sprites={sprites}
        areSpritesLoaded={session.tilesetListState === 'ready'}
        enemyTypes={enemyTypes}
        activeTilesetId={session.activeTilesetId}
        playerConfig={playerConfig}
        conflictMap={session.conflictMap}
        resolveConflict={session.resolveConflict}
        leaveRequest={session.leaveRequest}
        renameMap={session.renameMap}
        onOpenProject={session.openProject}
        onSelectTab={painter.handleSelectTab}
        onMapDeleted={session.discardOpenMap}
        onEntryPointSaved={session.discardGameStart}
        onPlayerConfigSaved={(config, startsPreview) => {
          session.setSavedPlayerConfig(config)
          preview.stop()
          if (startsPreview) preview.startAfterRender()
        }}
      />
    </HudArtContext>
  )
}
