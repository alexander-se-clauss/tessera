import { TileCanvas } from './TileCanvas'
import { type ReactNode, useMemo } from 'react'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import { editorTokens as tok } from '../../../app/theme'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import type { EditorTab, EntryPoint, GameMap, MapGroup, MapEvent, MapObject, ObjectType, PlacedEnemy, PlacedNpc, SelectedCell, Tileset } from '../model'
import { itemKind } from '../model/gameplayItems'
import { spokenMessageIds } from '../model/npcs'
import type { StoryPhase } from '../model/story'
import { composedTileDefaultSolid } from '../model/tileCollision'
import { tileSection } from '../model/tilePixels'
import { findTileInGroups } from '../model/tileSettings'
import { positionOfTile, slotKey } from '../model/tileSlots'
import { getCellDisplay } from '../model/utils'
import { warpDestination } from '../model/warp'
import { useIsCellInView } from '../hooks/useIsCellInView'
import { tileText } from '../events/warpTexts'
import { AfterBattle, type EnemyEditing, EnemyInstanceEditor } from '../enemies'
import { NpcConversation, type NpcEditing, NpcInstanceEditor } from '../npcs'
import { EventInstanceEditor, GameStartEditor, ReturnRouteInspector, ReturnRouteList, SameTileLinks } from '../events'
import { ObjectInstanceEditor } from '../objects'
import { EventTypeIcon } from './EventTypeIcon'
import { type GameFlowChecks, GameFlowSection } from './GameFlowSection'
import { GameItemIcon } from './GameItemIcon'
import { InlineIcon } from './IconLabel'
import { InspectorAccordion, InspectorHeader } from './InspectorAccordion'
import type { ProjectItems } from './ItemIdField'
import { PhaseChanges, type PhaseEditing } from './PhaseChanges'
import { ObjectTypeThumbnail } from './ObjectTypeThumbnail'

const INSPECTOR_LABEL_SIZE = 11
const INSPECTOR_TEXT_SIZE = 13
const INSPECTOR_ROW_Y = 0.75

const NO_NPCS: Pick<GameMap, 'npcs' | 'phases'> = { npcs: [], phases: [] }

const TILE_TYPE_LABELS: Record<string, string> = {
  floor: 'Floor',
  wall: 'Wall',
  water: 'Water',
  object: 'Object',
}

function composedMetadata(tileset: Tileset, tileIndex: number) {
  const [found] = findTileInGroups(tileset, tileIndex)
  if (!found) return null
  const { group, settings } = found
  return {
    tileType: settings?.tileType ?? group.metadata?.tileType ?? group.type,
    solid: composedTileDefaultSolid(tileset, tileIndex),
    groupName: group.name,
  }
}

type InspectorPanelProps = {
  mapGroups: MapGroup[]
  maps: GameMap[]
  /** As it is in the selected phase. */
  activeMap: GameMap | null
  /** Null in the built-in phase. */
  phaseEditing: PhaseEditing | null
  /** The named phases of the story. */
  storyPhases: StoryPhase[]
  tilesets: Tileset[]
  activeTileset: Tileset | null
  activeTab: EditorTab
  selectedCell: SelectedCell | null
  selectedTileIndex: number | null
  selectedEvent: MapEvent | null
  selectedObject: MapObject | null
  events: MapEvent[]
  /** The return routes on the open map. */
  returnWarps: MapEvent[]
  selectedReturnWarp: MapEvent | null
  /** Also for a return route, by its negative ID. */
  onSelectEvent: (eventId: number) => void
  objectTypes: ObjectType[]
  enemies: EnemyEditing
  npcs: NpcEditing
  projectItems: ProjectItems
  onUpdateEvent: (event: MapEvent, properties: Record<string, unknown>) => void
  onDeleteEvent: (event: MapEvent) => void
  gameStart: EntryPoint | null
  onUpdateGameStart: (gameStart: EntryPoint | null) => void
  /** Its tool is chosen or its marker is selected. An event has priority. */
  isGameStartSelected: boolean
  gameFlow: GameFlowChecks
  onUpdateObject: (objectId: string, updates: Partial<MapObject>) => void
  /** Opens the tile of an object in the tileset dialog. */
  onEditObjectTile: (objectType: ObjectType) => void
}

export function InspectorPanel({
  mapGroups,
  maps,
  activeMap,
  phaseEditing,
  storyPhases,
  activeTab,
  tilesets,
  activeTileset,
  selectedEvent,
  selectedObject,
  selectedCell,
  selectedTileIndex,
  events,
  returnWarps,
  selectedReturnWarp,
  onSelectEvent,
  objectTypes,
  enemies,
  npcs,
  projectItems,
  onUpdateEvent,
  onDeleteEvent,
  gameStart,
  onUpdateGameStart,
  isGameStartSelected,
  gameFlow,
  onUpdateObject,
  onEditObjectTile,
}: InspectorPanelProps) {
  const display = activeMap && selectedCell ? getCellDisplay(activeMap, selectedCell.x, selectedCell.y, events) : null
  const topTile = display ? (display.foreground ?? display.background ?? display.collision) : null
  const selectedTilesetTile = topTile?.tilesetId
    ? tilesets.find((tileset) => tileset.id === topTile.tilesetId)?.tiles.find((tile) => tile.index === topTile.tileIndex) ?? null
    : null
  const tileMeta = selectedTilesetTile?.metadata ?? null
  const selectedObjectType = selectedObject
    ? objectTypes.find((objectType) => String(objectType.id) === String(selectedObject.objectTypeId)) ?? null
    : null

  /** With the edits of all phases. */
  const draftMap = phaseEditing?.map ?? activeMap
  /** A half-typed value must not get into another phase. */
  const editorKey = (id: string) => `${phaseEditing?.phase.id ?? ''}:${id}`

  const spokenIds = useMemo(() => spokenMessageIds(draftMap ?? NO_NPCS), [draftMap])
  const eventOrRoute = selectedEvent ?? selectedReturnWarp
  const selection = eventOrRoute ?? selectedObject
  const isInView = useIsCellInView(activeMap?.id, selection)
  /** The map marks the selection, so its position is only told while it is scrolled out of view. */
  const position = selection && !isInView ? tileText(selection) : null
  const openSource = (route: MapEvent) => {
    const source = warpDestination(route.properties.destination)
    if (source) gameFlow.onShow({ mapId: source.mapId, eventId: -route.id })
  }

  const pickerTileInfo = (() => {
    if (activeTab !== 'background' || selectedTileIndex == null || !activeTileset) return null
    const regularTile = activeTileset.tiles.find((t) => t.index === selectedTileIndex) ?? null
    if (regularTile) return { type: 'regular' as const, tile: regularTile, meta: regularTile.metadata }
    if (activeTileset.tileMap && Object.keys(activeTileset.tileMap).length > 0) {
      const { col, row } = positionOfTile(selectedTileIndex, activeTileset.columns)
      if (slotKey(col, row) in activeTileset.tileMap) {
        return { type: 'composed' as const, col, row, tileset: activeTileset, meta: composedMetadata(activeTileset, selectedTileIndex) }
      }
    }
    return null
  })()

  const cellComposedTile = !selectedTilesetTile && !pickerTileInfo && topTile
    ? (() => {
        const tileset = topTile.tilesetId ? tilesets.find((t) => t.id === topTile.tilesetId) ?? null : null
        if (!tileset?.tileMap) return null
        const { col, row } = positionOfTile(topTile.tileIndex, tileset.columns)
        return slotKey(col, row) in tileset.tileMap ? { col, row, tileset, meta: composedMetadata(tileset, topTile.tileIndex) } : null
      })()
    : null

  const effectiveTile = pickerTileInfo?.type === 'regular' ? pickerTileInfo.tile : selectedTilesetTile
  const effectiveMeta = pickerTileInfo ? pickerTileInfo.meta : cellComposedTile?.meta ?? tileMeta
  const layerLabel = pickerTileInfo ? null : (display?.foreground ? 'Foreground' : display?.background ? 'Background' : display?.collision ? 'Collision' : null)

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        flex: 1,
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          pt: 0.5,
          pb: 1.25,
        }}
      >
        {activeTab !== 'objects' && activeTab !== 'enemies' && activeTab !== 'npcs' && activeTab !== 'events' && (
          <InspectorAccordion label="Tile Properties" defaultExpanded>
            {!pickerTileInfo && !topTile ? (
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {activeTab === 'background' ? 'Select a tile of the palette or the map to see its properties.' : 'Select a tile of the map to see its properties.'}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <TilePreviewBox>
                  {pickerTileInfo?.type === 'composed' ? (
                    <ComposedTileCanvas tileset={pickerTileInfo.tileset} col={pickerTileInfo.col} row={pickerTileInfo.row} size={72} />
                  ) : effectiveTile ? (
                    <Box component="img" src={effectiveTile.imageUrl} alt={`tile-${topTile?.tileIndex ?? selectedTileIndex}`} sx={{ width: 72, height: 72, display: 'block', imageRendering: 'pixelated' }} />
                  ) : cellComposedTile ? (
                    <ComposedTileCanvas tileset={cellComposedTile.tileset} col={cellComposedTile.col} row={cellComposedTile.row} size={72} />
                  ) : (
                    <Typography sx={{ fontSize: INSPECTOR_TEXT_SIZE, color: '#8f9baa' }}>No tile selected</Typography>
                  )}
                </TilePreviewBox>
                <PropRow label="Type" value={effectiveMeta ? (TILE_TYPE_LABELS[String(effectiveMeta.tileType)] ?? String(effectiveMeta.tileType)) : '—'} valueColor={effectiveMeta ? '#EF9F27' : undefined} />
                <PropRow label="Solid" value={effectiveMeta ? (effectiveMeta.solid ? 'Yes' : 'No') : '—'} valueColor={effectiveMeta ? (effectiveMeta.solid ? '#E24B4A' : '#97C459') : undefined} />
                <PropRow label="Group" value={effectiveMeta?.groupName ? String(effectiveMeta.groupName) : '—'} />
                <PropRow label="Layer" value={layerLabel ?? '—'} />
              </Box>
            )}
          </InspectorAccordion>
        )}

        {phaseEditing && activeTab === 'objects' && (
          <PhaseChanges {...phaseEditing} kind="objects" selected={selectedObject} nameOf={(object) => objectTypes.find(({ id }) => String(id) === String((object as MapObject).objectTypeId))?.name ?? 'Object'} />
        )}
        {phaseEditing && activeTab === 'enemies' && (
          <PhaseChanges {...phaseEditing} kind="enemies" selected={enemies.selectedEnemy} nameOf={(enemy) => enemies.enemyTypes.find(({ id }) => id === (enemy as PlacedEnemy).enemyTypeId)?.name ?? 'Enemy'} />
        )}
        {phaseEditing && activeTab === 'npcs' && (
          <PhaseChanges {...phaseEditing} kind="npcs" selected={npcs.selectedNpc} nameOf={(npc) => npcs.looks.get((npc as PlacedNpc).spriteId)?.name ?? 'NPC'} />
        )}

        {activeTab === 'objects' ? (
          <>
            <InspectorAccordion label="Object Properties" defaultExpanded>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <TilePreviewBox>
                  {selectedObjectType ? (
                    <ObjectTypeThumbnail objectType={selectedObjectType} tilesets={tilesets} size={72} />
                  ) : (
                    <Typography sx={{ fontSize: INSPECTOR_TEXT_SIZE, color: '#8f9baa' }}>No object selected</Typography>
                  )}
                </TilePreviewBox>
                {selectedObject && selectedObjectType ? (
                  <>
                    <PropRow label="Name" value={selectedObjectType.name} />
                    {position && <PropRow label="Position" value={position} />}
                  </>
                ) : null}
              </Box>
            </InspectorAccordion>
            {selectedObject ? (
              <InspectorAccordion label="Instance Settings" defaultExpanded>
                <ObjectInstanceEditor key={phaseEditing?.phase.id} omitsDefaults={phaseEditing !== null} projectItems={projectItems} object={selectedObject} objectType={selectedObjectType} tilesets={tilesets} hideHeader onUpdate={onUpdateObject} onEditTile={onEditObjectTile} mapObjects={activeMap?.objects ?? []} mapEvents={events.filter((event) => event.mapId === activeMap?.id)} mapEnemies={activeMap?.enemies ?? []} />
              </InspectorAccordion>
            ) : null}
          </>
        ) : activeTab === 'enemies' ? (
          activeMap && enemies.selectedEnemy ? (
            <InspectorAccordion label="Enemy Properties" defaultExpanded>
              <EnemyInstanceEditor
                key={editorKey(enemies.selectedEnemy.id)}
                enemy={enemies.selectedEnemy}
                enemyTypes={enemies.enemyTypes}
                looks={enemies.looks}
                map={activeMap}
                mapEvents={events.filter((event) => event.mapId === activeMap.id)}
                obstacle={enemies.obstacles.get(enemies.selectedEnemy.id) ?? null}
                onUpdate={enemies.onUpdate}
                projectSounds={enemies.projectSounds}
                // The open map can have an older one.
                fightMusic={(maps.find(({ id }) => id === activeMap.id) ?? activeMap).fightMusic}
                onEditType={enemies.onConfigure}
              />
            </InspectorAccordion>
          ) : <InspectorHeader label="Enemy Properties" hint="Select an enemy to edit it." />
        ) : activeTab === 'npcs' ? (
          activeMap && npcs.selectedNpc ? (
            <InspectorAccordion label="NPC Properties" defaultExpanded>
              <NpcInstanceEditor key={editorKey(npcs.selectedNpc.id)} npc={npcs.selectedNpc} looks={npcs.looks} map={activeMap} onUpdate={npcs.onUpdate}>
                <NpcConversation
                  npc={npcs.selectedNpc} npcs={activeMap.npcs} events={events} maps={maps} projectItems={projectItems} storyPhases={storyPhases} phaseEditing={phaseEditing}
                  areEventsLoaded={npcs.areEventsLoaded} onCreateMessage={npcs.onCreateMessage} onUpdate={npcs.onUpdate} onUpdateEvent={onUpdateEvent}
                />
              </NpcInstanceEditor>
            </InspectorAccordion>
          ) : <InspectorHeader label="NPC Properties" hint="Select an NPC to edit it." />
        ) : activeTab === 'events' ? (
          <>
            {isGameStartSelected && !eventOrRoute ? (
              <InspectorAccordion key="game-start" label="Game Start Properties" defaultExpanded>
                <GameStartEditor gameStart={gameStart} maps={maps} onUpdate={onUpdateGameStart} />
              </InspectorAccordion>
            ) : !eventOrRoute ? (
              <InspectorHeader label="Event Properties" hint="Select an event to edit it." />
            ) : (
              <InspectorAccordion key="event" label="Event Properties" defaultExpanded>
                {selectedEvent ? (
                  <EventInstanceEditor
                    mapGroups={mapGroups}
                    key={selectedEvent.id}
                    maps={maps.map(map => map.id === activeMap?.id ? activeMap : map)}
                    tilesets={tilesets}
                    event={selectedEvent}
                    mapEvents={events}
                    spokenIds={spokenIds}
                    projectItems={projectItems}
                    storyPhases={storyPhases}
                    position={position}
                    onUpdate={onUpdateEvent}
                  />
                ) : selectedReturnWarp ? (
                  <ReturnRouteInspector route={selectedReturnWarp} maps={maps} position={position} onOpenSource={() => openSource(selectedReturnWarp)} />
                ) : null}
                <SameTileLinks selected={eventOrRoute} events={events} returnRoutes={returnWarps} gameStart={gameStart} onSelect={onSelectEvent} />
              </InspectorAccordion>
            )}

            <GameFlowSection
              {...gameFlow}
              storyPhases={storyPhases}
              maps={maps}
              activeEvents={events}
              tilesets={tilesets}
              objectTypes={objectTypes}
              enemyTypes={enemies.enemyTypes}
              gameStart={gameStart}
            />

            {events.length === 0 && returnWarps.length === 0 ? <InspectorHeader label="Events (0)" /> : (
              <InspectorAccordion label={events.length === 0 ? 'Events (0)' : 'Events'} defaultExpanded>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                  {events.map((event) => (
                    <Box key={event.id} sx={{ px: 1, py: INSPECTOR_ROW_Y, borderRadius: '6px', bgcolor: selectedEvent?.id === event.id ? 'rgba(93,158,255,0.12)' : 'transparent', '&:hover': { bgcolor: selectedEvent?.id === event.id ? 'rgba(93,158,255,0.14)' : 'rgba(255,255,255,0.035)' } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <EventTypeIcon type={event.type} />
                        <Typography sx={{ fontSize: INSPECTOR_TEXT_SIZE, fontWeight: selectedEvent?.id === event.id ? 600 : 500 }}>
                          {event.name}
                        </Typography>
                        <Box sx={{ ml: 'auto', fontSize: INSPECTOR_LABEL_SIZE, color: '#8f9baa' }}>
                          ({event.x},{event.y})
                        </Box>
                        <Tooltip title="Delete event">
                          <IconButton
                            size="small"
                            onClick={(clickEvent) => {
                              clickEvent.stopPropagation()
                              onDeleteEvent(event)
                            }}
                            sx={{
                              ml: 0.25,
                              width: 22,
                              height: 22,
                              color: '#667383',
                              borderRadius: '6px',
                              '&:hover': {
                                color: '#ff7b72',
                                bgcolor: 'rgba(255,123,114,0.10)',
                              },
                            }}
                          >
                            <DeleteOutlineRoundedIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                      <Typography sx={{ pl: 2.5, pt: 0.35, fontSize: INSPECTOR_LABEL_SIZE, color: '#667383' }}>
                        <RequiredItemIcon event={event} projectItems={projectItems} />
                        {eventSubtext(event, projectItems.items)}
                      </Typography>
                    </Box>
                  ))}
                  <ReturnRouteList routes={returnWarps} maps={maps} selectedId={selectedReturnWarp?.id ?? null} onSelect={onSelectEvent} />
                </Box>
              </InspectorAccordion>
            )}
          </>
        ) : null}
        {activeTab === 'enemies' && activeMap && activeMap.enemies.length > 0 && (
          <InspectorAccordion label="After Battle" defaultExpanded>
            <AfterBattle
              key={activeMap.id} events={events.filter((event) => event.mapId === activeMap.id)} areEventsLoaded={enemies.areEventsLoaded}
              onCreate={enemies.onCreateAfterBattle} onOpen={enemies.onOpenEvent}
            />
          </InspectorAccordion>
        )}
      </Box>
    </Box>
  )
}

const tilePreviewBoxSx = {
  height: 96,
  borderRadius: '6px',
  bgcolor: tok.surface.deep,
  border: '1px solid rgba(255,255,255,0.07)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  overflow: 'hidden',
  backgroundImage: `
    linear-gradient(45deg, rgba(255,255,255,0.04) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(255,255,255,0.04) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.04) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.04) 75%)
  `,
  backgroundSize: '10px 10px',
  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
} as const

function TilePreviewBox({ children }: { children: ReactNode }) {
  return <Box sx={tilePreviewBoxSx}>{children}</Box>
}

function ComposedTileCanvas({ tileset, col, row, size }: { tileset: Tileset; col: number; row: number; size: number }) {
  return (
    <TileCanvas
      imageUrl={tileset.imageUrl}
      section={tileSection(tileset, col, row)}
      size={size}
      label={`${tileset.name} tile ${row * tileset.columns + col}`}
      sx={{ width: size, height: size, display: 'block' }}
    />
  )
}

function PropRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        px: 0.25,
        py: 0.25,
        fontSize: INSPECTOR_TEXT_SIZE,
      }}
    >
      <Typography sx={{ fontSize: INSPECTOR_TEXT_SIZE, color: '#8f9baa', fontFamily: 'inherit' }}>{label}</Typography>
      <Typography sx={{ fontSize: INSPECTOR_TEXT_SIZE, fontWeight: 600, color: valueColor ?? '#d6dee8', fontFamily: 'inherit' }}>
        {value}
      </Typography>
    </Box>
  )
}

function RequiredItemIcon({ event, projectItems }: { event: MapEvent; projectItems: ProjectItems }) {
  const interaction = event.properties.interaction as Record<string, unknown> | undefined
  if (interaction?.type !== 'item') return null
  const item = { itemType: String(interaction.itemType ?? 'item'), itemId: String(interaction.itemId ?? '') }
  return <InlineIcon><GameItemIcon item={item} projectItems={projectItems} size={16} /></InlineIcon>
}

function eventSubtext(event: MapEvent, items: ProjectItems['items']) {
  const interaction = event.properties.interaction as Record<string, unknown> | undefined
  if (interaction?.type === 'item') {
    const itemType = String(interaction.itemType ?? 'item')
    const kind = itemKind({ itemType, itemId: String(interaction.itemId ?? '') }, items)
    const name = kind === 'equipment'
      ? items.find(({ id }) => id === interaction.itemId)?.name ?? 'item'
      : kind === 'custom' ? 'quest item' : kind.replace(/_/g, ' ')
    const amount = Number(interaction.amount ?? 1)
    return `requires: ${name}${amount > 1 ? ` x${amount}` : ''}`
  }
  if (interaction?.type === 'trigger') return `fires: ${String(interaction.triggerId ?? 'trigger')}`
  if (event.type === 'npc') return 'npc interaction'
  if (event.type === 'checkpoint') return 'Sets the respawn point'
  if (event.type === 'game_end') return 'Victory'
  if (event.type === 'advance_story') return 'Advances the story'
  if (event.type === 'door') return 'door event'
  if (event.type === 'teleport' || event.type === 'warp') return 'warp'
  if (event.type === 'trigger') return 'trigger'
  if (event.type === 'message') return 'message'
  if (event.type === 'sound') return 'sound'
  if (event.type === 'item') return 'item event'
  return 'script: custom handler'
}
