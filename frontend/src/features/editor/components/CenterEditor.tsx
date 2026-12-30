import { Box, Tab, Tabs, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import type { DrawMode, EditorTab, EntryPoint, EventTool, GameMap, MapEvent, ObjectType, SelectedArea, SelectedCell, SpawnPoint, Tileset } from '../model/types'
import type { StoryPhase } from '../model/story'
import type { ListState } from '../hooks/useEditorSession'
import type { MapLoadState } from '../hooks/useMapAutosave'
import { EnemiesPalette, type EnemyEditing, EnemyLayer } from '../enemies'
import { ReturnRouteLayer } from '../events'
import { type NpcEditing, NpcLayer, NpcsPalette } from '../npcs'
import type { MapKeyboardActions } from './MapCursor'
import { MapEditorArea } from './MapEditorArea'
import type { BlockedEditNotice } from '../hooks/usePhaseMap'
import { PhaseNotice } from './PhaseNotice'
import { BackgroundPalette } from './palette/BackgroundPalette'
import { ObjectsPalette } from './palette/ObjectsPalette'
import { EventsPalette } from './palette/EventsPalette'
import { PaletteOrHint, type PaletteActions } from './palette/PaletteHint'
import { TilesetSelector } from './palette/TilesetSelector'
import { tilesetsForTab } from './palette/tiles'

const submenuHeight = 160

/** What the tab edits is not part of a phase. */
const SHARED_TEXT: Partial<Record<EditorTab, string>> = {
  background: 'Tiles are the same in all phases.',
  events: 'Events are the same in all phases.',
}

type CenterEditorProps = {
  /** Floats above the canvas. */
  tools: ReactNode
  /** As it is in the selected phase. */
  activeMap: GameMap | null
  /** The named phases of the story. */
  storyPhases: StoryPhase[]
  blockedEdit: BlockedEditNotice | null
  mapLoadState: MapLoadState | null
  onRetryLoadMap: () => void
  maps: GameMap[]
  mapListState: ListState
  onRetryLoadMaps: () => void
  onCreateMap: () => void
  tilesetListState: ListState
  paletteActions: PaletteActions
  activeTileset: Tileset | null
  tilesets: Tileset[]
  activeTilesetId: number | null
  activeTab: EditorTab
  drawMode: DrawMode
  showGrid: boolean
  selectedTileIndex: number | null
  selectedObjectTypeId: string | null
  selectedObjectId: string | null
  selectedCell: SelectedCell | null
  selectedArea: SelectedArea | null
  events: MapEvent[]
  returnWarps: MapEvent[]
  selectedReturnWarp: MapEvent | null
  objectTypes: ObjectType[]
  enemies: EnemyEditing
  npcs: NpcEditing
  selectedEventTypeForPlacement: EventTool | null
  spawnPoint: SpawnPoint | null
  temporaryEntryPoint: EntryPoint | null
  onSelectTileset: (tilesetId: number | null) => void
  onSelectTab: (tab: EditorTab) => void
  onSelectTile: (tileIndex: number | null) => void
  onSelectObjectType: (objectTypeId: string | null) => void
  onSelectEventType: (eventType: EventTool | null) => void
  onCellMouseDown: (x: number, y: number) => void
  onCellHover: (x: number, y: number) => void
  onMapLeave: () => void
  onCellMouseUp: (x: number, y: number) => void
  onCellContextMenu: (mouseX: number, mouseY: number, cellX: number, cellY: number) => void
  keyboard: MapKeyboardActions
  onSelectMap?: (mapId: number) => void
}

export function CenterEditor(props: CenterEditorProps) {
  const { activeMap, enemies, npcs, storyPhases } = props
  const hasPhases = storyPhases.length > 0
  const sharedText = hasPhases && SHARED_TEXT[props.activeTab]
  const tilesetOptions = tilesetsForTab(props.tilesets, props.activeTab)

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', width: '100%', height: '100%', minWidth: 0, minHeight: 0, background: tok.surface.canvas }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          background: tok.surface.canvas,
          minHeight: 36,
          px: 0,
        }}
      >
        <Tabs
          value={props.activeTab}
          onChange={(_event, value) => props.onSelectTab(value)}
          variant="standard"
          sx={{
            minHeight: 36,
            flexShrink: 0,
            '& .MuiTab-root': {
              minHeight: 36,
              // Leaves room for the name of the tileset in a narrow window.
              minWidth: 0,
              textTransform: 'none',
              color: '#8f9baa',
            },
            '& .Mui-selected': { color: tok.accent.main },
            '& .MuiTabs-indicator': { height: 2, bgcolor: tok.accent.main },
          }}
        >
          <Tab value="background" label="Background" />
          <Tab value="objects" label="Objects" />
          <Tab value="enemies" label="Enemies" />
          <Tab value="npcs" label="NPCs" />
          <Tab value="events" label="Events" />
          <Tab value="collision" label="Collision" />
        </Tabs>
        {tilesetOptions ? (
          <TilesetSelector
            value={props.activeTilesetId}
            tilesets={tilesetOptions}
            onChange={props.onSelectTileset}
          />
        ) : null}
      </Box>

      {/* The Collision tab only shows what is solid, so it has nothing to choose. */}
      {props.activeTab !== 'collision' && (
        <Box
          sx={{
            height: submenuHeight,
            flexShrink: 0,
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            background: tok.surface.canvas,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {props.activeTab === 'background' || props.activeTab === 'objects' ? (
            <PaletteOrHint
              {...props.paletteActions}
              tab={props.activeTab}
              tilesetListState={props.tilesetListState}
              tilesets={tilesetOptions ?? []}
              activeTileset={props.activeTileset}
              objectTypes={props.objectTypes}
            >
              {props.activeTab === 'background' ? (
                <BackgroundPalette
                  activeTileset={props.activeTileset}
                  selectedTileIndex={props.selectedTileIndex}
                  onSelectTile={props.onSelectTile}
                />
              ) : (
                <ObjectsPalette
                  activeTileset={props.activeTileset}
                  selectedTileIndex={props.selectedTileIndex}
                  selectedObjectTypeId={props.selectedObjectTypeId}
                  objectTypes={props.objectTypes}
                  onSelectTile={props.onSelectTile}
                  onSelectObjectType={props.onSelectObjectType}
                />
              )}
            </PaletteOrHint>
          ) : null}
          {props.activeTab === 'enemies' ? (
            <EnemiesPalette
              enemyTypes={enemies.enemyTypes}
              listState={enemies.listState}
              looks={enemies.looks}
              chosenEnemyTypeId={enemies.chosenEnemyTypeId}
              onChoose={enemies.onChoose}
              onConfigure={() => enemies.onConfigure()}
              onRetryLoad={enemies.onRetryLoad}
            />
          ) : null}
          {props.activeTab === 'npcs' ? <NpcsPalette {...npcs} /> : null}
          {props.activeTab === 'events' ? (
            <EventsPalette
              hasStory={hasPhases}
              selectedEventTypeForPlacement={props.selectedEventTypeForPlacement}
              onSelectEventType={props.onSelectEventType}
            />
          ) : null}
          {sharedText && <Typography sx={{ flexShrink: 0, px: 1.5, pb: 1, fontSize: 12, color: 'text.secondary' }}>{sharedText}</Typography>}
        </Box>
      )}

      <Box sx={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: tok.surface.deep, overflow: 'hidden' }}>
        <MapEditorArea
          activeMap={props.activeMap}
          loadState={props.mapLoadState}
          onRetryLoad={props.onRetryLoadMap}
          maps={props.maps}
          mapListState={props.mapListState}
          onRetryLoadMaps={props.onRetryLoadMaps}
          onCreateMap={props.onCreateMap}
          tilesets={props.tilesets}
          activeTab={props.activeTab}
          drawMode={props.drawMode}
          showGrid={props.showGrid}
          selectedCell={props.selectedCell}
          selectedArea={props.selectedArea}
          selectedObjectId={props.selectedObjectId}
          events={props.events}
          objectTypes={props.objectTypes}
          spawnPoint={props.spawnPoint}
          temporaryEntryPoint={props.temporaryEntryPoint}
          onCellMouseDown={props.onCellMouseDown}
          onCellHover={props.onCellHover}
          onMapLeave={props.onMapLeave}
          onCellMouseUp={props.onCellMouseUp}
          onCellContextMenu={props.onCellContextMenu}
          {...props.keyboard}
          onSelectMap={props.onSelectMap}
          overlay={activeMap && (
            <>
              {npcs.listState !== 'loading' && (
                <NpcLayer npcs={activeMap.npcs} looks={npcs.looks} map={activeMap} activeTab={props.activeTab} selectedNpcId={npcs.selectedNpc?.id ?? null} />
              )}
              {enemies.listState !== 'loading' && (
                <EnemyLayer
                  enemies={activeMap.enemies}
                  looks={enemies.looks}
                  map={activeMap}
                  activeTab={props.activeTab}
                  selectedEnemyId={enemies.selectedEnemy?.id ?? null}
                  obstacles={enemies.obstacles}
                />
              )}
              {props.activeTab === 'events' && (
                <ReturnRouteLayer routes={props.returnWarps} events={props.events} map={activeMap} selectedId={props.selectedReturnWarp?.id ?? null} />
              )}
            </>
          )}
        />
        {activeMap && hasPhases && <PhaseNotice notice={props.blockedEdit} />}
        {props.tools}
      </Box>
    </Box>
  )
}
