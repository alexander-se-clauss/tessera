import { Box } from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import type { EnemyEditing } from '../enemies'
import type { NpcEditing } from '../npcs'
import type { DrawMode, EditorTab, EntryPoint, EventTool, GameMap, MapEvent, MapGroup, MapObject, ObjectType, Project, SelectedArea, SelectedCell, SpawnPoint, Tileset } from '../model'
import type { StoryPhase } from '../model/story'
import { toSpriteOption } from './actor-settings/spriteOptions'
import type { ListState } from '../hooks/useEditorSession'
import type { BlockedEditNotice } from '../hooks/usePhaseMap'
import type { MapLoadState } from '../hooks/useMapAutosave'
import { CenterEditor } from './CenterEditor'
import type { GameFlowChecks } from './GameFlowSection'
import type { MapKeyboardActions } from './MapCursor'
import { InspectorPanel } from './InspectorPanel'
import type { PaletteActions } from './palette/PaletteHint'
import type { PhaseEditing } from './PhaseChanges'
import { PlayMessage } from './PlayMessage'
import { ProjectTreePanel } from './ProjectTreePanel'
import { GroupEditor } from '../groups/GroupEditor'
import { GroupDetailPanel } from '../groups/GroupDetailPanel'
import { EditorTools } from './EditorTools'
import type { StartPositions } from './StartMenu'

type EditorBodyProps = {
  activeProject: Project | null
  maps: GameMap[]
  mapListState: ListState
  onRetryLoadMaps: () => void
  mapGroups: MapGroup[]
  /** False until the groups of the project are loaded. */
  canCreateGroup: boolean
  mapGroupsFailed: boolean
  onRetryLoadMapGroups: () => void
  /** As it is in the selected phase. */
  activeMap: GameMap | null
  storyPhases: StoryPhase[]
  /** Null for the built-in phase. */
  phaseId: string | null
  /** Null in the built-in phase. */
  phaseEditing: PhaseEditing | null
  onSelectPhase: (phaseId: string | null) => void
  blockedEdit: BlockedEditNotice | null
  mapLoadState: MapLoadState | null
  onRetryLoadMap: () => void
  activeGroup: MapGroup | null
  tilesets: Tileset[]
  /** For the icons of the items. */
  sprites: Tileset[]
  tilesetListState: ListState
  paletteActions: PaletteActions
  activeTileset: Tileset | null
  activeTilesetId: number | null
  activeTab: EditorTab
  drawMode: DrawMode
  selectedTileIndex: number | null
  selectedObjectTypeId: string | null
  selectedObjectId: string | null
  selectedCell: SelectedCell | null
  selectedArea: SelectedArea | null
  selectedEvent: MapEvent | null
  selectedObject: MapObject | null
  events: MapEvent[]
  /** The return routes on the open map, only for the Events tab. They are selected by their negative ID. */
  returnWarps: MapEvent[]
  selectedReturnWarp: MapEvent | null
  onSelectEvent: (eventId: number) => void
  gameRunning: boolean
  gamePaused: boolean
  playBlockedReason: string | null
  playMessage: string | null
  objectTypes: ObjectType[]
  enemies: EnemyEditing
  npcs: NpcEditing
  onSelectMap: (mapId: number) => void
  onSelectGroup: (groupId: number) => void
  onSelectTileset: (tilesetId: number | null) => void
  onAddMap: () => void
  onCreateGroup: () => void
  onAddMapToGroup: (groupId: number) => void
  onSelectTab: (tab: EditorTab) => void
  onSelectDrawMode: (drawMode: DrawMode) => void
  onSelectTile: (tileIndex: number | null) => void
  onSelectObjectType: (objectTypeId: string | null) => void
  selectedEventTypeForPlacement: EventTool | null
  onSelectEventType: (eventType: EventTool | null) => void
  onUpdateEvent: (event: MapEvent, properties: Record<string, unknown>) => void
  onDeleteEvent: (event: MapEvent) => void
  onUpdateGameStart: (gameStart: EntryPoint | null) => void
  gameFlow: GameFlowChecks
  onUpdateObject: (objectId: string, updates: Partial<MapObject>) => void
  onEditObjectTile: (objectType: ObjectType) => void
  onCellMouseDown: (x: number, y: number) => void
  onCellHover: (x: number, y: number) => void
  onMapLeave: () => void
  onCellMouseUp: (x: number, y: number) => void
  spawnPoint: SpawnPoint | null
  temporaryEntryPoint: EntryPoint | null
  onCellContextMenu: (mouseX: number, mouseY: number, cellX: number, cellY: number) => void
  /** What the keyboard does in a cell of the map. */
  keyboard: MapKeyboardActions
  onPlayPause: () => void
  startPositions: StartPositions | null
  /** Its tool is chosen or its marker is selected. */
  isGameStartSelected: boolean
  activeMapId: number | null
  activeGroupId: number | null
}

export function EditorBody(props: EditorBodyProps) {
  const {
    activeProject,
    maps,
    mapGroups,
    activeMap,
    activeGroup,
    tilesets,
    activeTileset,
    activeTilesetId,
    activeTab,
    drawMode,
    selectedTileIndex,
    selectedObjectTypeId,
    selectedObjectId,
    selectedCell,
    selectedArea,
    selectedEvent,
    selectedObject,
    events,
    gameRunning,
    gamePaused,
    onSelectMap,
    onSelectGroup,
    onSelectTileset,
    onAddMap,
    onCreateGroup,
    onAddMapToGroup,
    onSelectTab,
    onSelectDrawMode,
    onSelectTile,
    onSelectObjectType,
    onCellMouseDown,
    onCellHover,
    onMapLeave,
    onCellMouseUp,
    spawnPoint,
    temporaryEntryPoint,
    onCellContextMenu,
    onPlayPause,
    activeMapId,
    activeGroupId,
  } = props
  const items = activeProject?.equipment?.items
  const projectItems = useMemo(() => ({ items: items ?? [], sprites: props.sprites.map(toSpriteOption) }), [items, props.sprites])
  const [showGrid, setShowGrid] = useState(true)
  const [selectedGroupCell, setSelectedGroupCell] = useState<{ col: number; row: number } | null>(null)

  const isGroupMode = activeGroup != null && activeProject != null

  useEffect(() => {
    setSelectedGroupCell(null)
  }, [activeGroupId])

  return (
    <Box
      sx={{
        position: 'relative',
        display: 'grid',
        gridTemplateColumns: '280px minmax(640px, 1fr) 280px',
        flex: 1,
        minHeight: 0,
        overflowX: 'auto',
        gap: '16px',
        alignItems: 'stretch',
        background: tok.surface.body,
      }}
    >
      <ProjectTreePanel
        project={activeProject}
        maps={maps}
        mapListState={props.mapListState}
        onRetryLoadMaps={props.onRetryLoadMaps}
        mapGroups={mapGroups}
        canCreateGroup={props.canCreateGroup}
        groupsFailed={props.mapGroupsFailed}
        onRetryLoadGroups={props.onRetryLoadMapGroups}
        storyPhases={props.storyPhases}
        phaseId={props.phaseId}
        onSelectPhase={props.onSelectPhase}
        activeMapId={activeMapId}
        activeGroupId={activeGroupId}
        onSelectMap={onSelectMap}
        onSelectGroup={onSelectGroup}
        onAddMap={onAddMap}
        onCreateGroup={onCreateGroup}
        onAddMapToGroup={onAddMapToGroup}
      />
      {isGroupMode ? (
        <>
          <PlayMessage text={props.playMessage} sx={{ bottom: 24, left: '50%', transform: 'translateX(-50%)' }} />
          <GroupEditor
            group={activeGroup}
            maps={maps}
            tilesets={tilesets}
            selectedCell={selectedGroupCell}
            onSelectCell={(col, row) => setSelectedGroupCell({ col, row })}
          />
          <GroupDetailPanel
            key={activeGroup.id}
            group={activeGroup}
            projectId={activeProject.id}
            projectSounds={activeProject.sounds}
            maps={maps}
            selectedCell={selectedGroupCell}
            onOpenMap={onSelectMap}
            onCellDeselect={() => setSelectedGroupCell(null)}
          />
        </>
      ) : (
        <>
          <CenterEditor
            tools={(
              <EditorTools
                drawMode={activeTab === 'collision' ? null : drawMode}
                showGrid={showGrid}
                gameRunning={gameRunning}
                gamePaused={gamePaused}
                playBlockedReason={props.playBlockedReason}
                playMessage={props.playMessage}
                start={props.startPositions}
                onSelectDrawMode={onSelectDrawMode}
                onToggleGrid={() => setShowGrid((prev) => !prev)}
                onPlayPause={onPlayPause}
              />
            )}
            activeMap={activeMap}
            storyPhases={props.storyPhases}
            blockedEdit={props.blockedEdit}
            mapLoadState={props.mapLoadState}
            onRetryLoadMap={props.onRetryLoadMap}
            maps={maps}
            mapListState={props.mapListState}
            onRetryLoadMaps={props.onRetryLoadMaps}
            onCreateMap={onAddMap}
            tilesetListState={props.tilesetListState}
            paletteActions={props.paletteActions}
            activeTileset={activeTileset}
            tilesets={tilesets}
            activeTilesetId={activeTilesetId}
            activeTab={activeTab}
            drawMode={drawMode}
            showGrid={showGrid}
            selectedTileIndex={selectedTileIndex}
            selectedObjectTypeId={selectedObjectTypeId}
            selectedObjectId={selectedObjectId}
            selectedCell={selectedCell ?? selectedEvent}
            selectedArea={selectedArea}
            events={events}
            returnWarps={props.returnWarps}
            selectedReturnWarp={props.selectedReturnWarp}
            objectTypes={props.objectTypes}
            enemies={props.enemies}
            npcs={props.npcs}
            onSelectTileset={onSelectTileset}
            onSelectTab={onSelectTab}
            onSelectTile={onSelectTile}
            onSelectObjectType={onSelectObjectType}
            selectedEventTypeForPlacement={props.selectedEventTypeForPlacement}
            onSelectEventType={props.onSelectEventType}
            spawnPoint={spawnPoint}
            temporaryEntryPoint={temporaryEntryPoint}
            onCellMouseDown={onCellMouseDown}
            onCellHover={onCellHover}
            onMapLeave={onMapLeave}
            onCellMouseUp={onCellMouseUp}
            onCellContextMenu={onCellContextMenu}
            keyboard={props.keyboard}
            onSelectMap={onSelectMap}
          />
          <InspectorPanel
            mapGroups={mapGroups}
            maps={maps}
            activeMap={activeMap}
            phaseEditing={props.phaseEditing}
            storyPhases={props.storyPhases}
            tilesets={tilesets}
            activeTileset={activeTileset}
            activeTab={activeTab}
            selectedCell={selectedCell}
            selectedTileIndex={drawMode === 'select' && selectedCell ? null : selectedTileIndex}
            selectedEvent={selectedEvent}
            selectedObject={selectedObject}
            events={events}
            returnWarps={props.returnWarps}
            selectedReturnWarp={props.selectedReturnWarp}
            onSelectEvent={props.onSelectEvent}
            objectTypes={props.objectTypes}
            enemies={props.enemies}
            npcs={props.npcs}
            projectItems={projectItems}
            onUpdateEvent={props.onUpdateEvent}
            onDeleteEvent={props.onDeleteEvent}
            gameStart={activeProject?.entryPoint ?? null}
            onUpdateGameStart={props.onUpdateGameStart}
            isGameStartSelected={props.isGameStartSelected}
            gameFlow={props.gameFlow}
            onUpdateObject={props.onUpdateObject}
            onEditObjectTile={props.onEditObjectTile}
          />
        </>
      )}
    </Box>
  )
}
