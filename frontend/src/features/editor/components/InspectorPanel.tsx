import { TileCanvas } from './TileCanvas'
import type { ReactNode } from 'react'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import { editorTokens as tok } from '../../../app/theme'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import FlagRoundedIcon from '@mui/icons-material/FlagRounded'
import BoltIcon from '@mui/icons-material/Bolt'
import MessageIcon from '@mui/icons-material/Message'
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom'
import FlightTakeoffIcon from '@mui/icons-material/FlightTakeoff'
import AdsClickIcon from '@mui/icons-material/AdsClick'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import CodeIcon from '@mui/icons-material/Code'
import type { EditorTab, EntryPoint, GameMap, MapGroup, MapEvent, MapObject, ObjectType, SelectedCell, Tileset } from '../model'
import { itemKind } from '../model/gameplayItems'
import { composedTileDefaultSolid } from '../model/tileCollision'
import { tileSection } from '../model/tilePixels'
import { findTileInGroups } from '../model/tileSettings'
import { positionOfTile, slotKey } from '../model/tileSlots'
import { getCellDisplay } from '../model/utils'
import { warpDestination } from '../model/warp'
import { type EnemyEditing, EnemyInstanceEditor } from '../enemies'
import { type NpcEditing, NpcInstanceEditor } from '../npcs'
import { EventInstanceEditor, GameStartEditor, ReturnRouteInspector, ReturnRouteList, SameTileLinks } from '../events'
import { ObjectInstanceEditor } from '../objects'
import { type GameFlowChecks, GameFlowSection } from './GameFlowSection'
import { InspectorAccordion } from './InspectorAccordion'
import type { ProjectItems } from './ItemIdField'
import { ObjectTypeThumbnail } from './ObjectTypeThumbnail'
import { WarpIcon } from './WarpIcon'

const INSPECTOR_LABEL_SIZE = 11
const INSPECTOR_TEXT_SIZE = 13
const INSPECTOR_ROW_Y = 0.75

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
  activeMap: GameMap | null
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
  gameFlow: GameFlowChecks
  onUpdateObject: (objectId: string, updates: Partial<MapObject>) => void
  /** Opens the tile of an object in the tileset dialog. */
  onEditObjectTile: (objectType: ObjectType) => void
}

export function InspectorPanel({
  mapGroups,
  maps,
  activeMap,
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

  const eventOrRoute = selectedEvent ?? selectedReturnWarp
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
          '& .MuiInputBase-root': {
            borderRadius: '8px',
            background: '#111923',
            color: '#d6dee8',
          },
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(255,255,255,0.12)',
          },
          '& .MuiInputBase-root:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(255,255,255,0.18)',
          },
          '& .Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(93,158,255,0.65) !important',
          },
          '& .MuiInputLabel-root': {
            color: '#8f9baa',
          },
          '& .MuiInputLabel-root.Mui-focused': {
            color: tok.accent.main,
          },
        }}
      >
        {activeTab !== 'objects' && activeTab !== 'enemies' && activeTab !== 'npcs' && activeTab !== 'events' && (
          <InspectorAccordion label="Tile Properties" defaultExpanded>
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
          </InspectorAccordion>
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
                    <PropRow label="Position" value={`${selectedObject.x}, ${selectedObject.y}`} />
                  </>
                ) : null}
              </Box>
            </InspectorAccordion>
            {selectedObject ? (
              <InspectorAccordion label="Instance Settings" defaultExpanded>
                <ObjectInstanceEditor projectItems={projectItems} object={selectedObject} objectType={selectedObjectType} tilesets={tilesets} hideHeader onUpdate={onUpdateObject} onEditTile={onEditObjectTile} mapObjects={activeMap?.objects ?? []} mapEvents={events.filter((event) => event.mapId === activeMap?.id)} mapEnemies={activeMap?.enemies ?? []} />
              </InspectorAccordion>
            ) : null}
          </>
        ) : activeTab === 'enemies' ? (
          <InspectorAccordion label="Enemy Properties" defaultExpanded>
            {activeMap && enemies.selectedEnemy ? (
              <EnemyInstanceEditor
                key={enemies.selectedEnemy.id}
                enemy={enemies.selectedEnemy}
                enemyTypes={enemies.enemyTypes}
                map={activeMap}
                mapEvents={events.filter((event) => event.mapId === activeMap.id)}
                obstacle={enemies.obstacles.get(enemies.selectedEnemy.id) ?? null}
                onUpdate={enemies.onUpdate}
                onEditType={enemies.onConfigure}
              />
            ) : (
              <Typography sx={{ fontSize: INSPECTOR_LABEL_SIZE, color: '#667383' }}>Select an enemy to edit it.</Typography>
            )}
          </InspectorAccordion>
        ) : activeTab === 'npcs' ? (
          <InspectorAccordion label="NPC Properties" defaultExpanded>
            {activeMap && npcs.selectedNpc ? (
              <NpcInstanceEditor key={npcs.selectedNpc.id} npc={npcs.selectedNpc} looks={npcs.looks} map={activeMap} onUpdate={npcs.onUpdate} />
            ) : (
              <Typography sx={{ fontSize: INSPECTOR_LABEL_SIZE, color: '#667383' }}>Select an NPC to edit it.</Typography>
            )}
          </InspectorAccordion>
        ) : activeTab === 'events' ? (
          <>
            <InspectorAccordion label="Event Properties" defaultExpanded>
              {selectedEvent ? (
                <EventInstanceEditor
                  mapGroups={mapGroups}
                  key={selectedEvent.id}
                  maps={maps.map(map => map.id === activeMap?.id ? activeMap : map)}
                  tilesets={tilesets}
                  event={selectedEvent}
                  mapEvents={events}
                  projectItems={projectItems}
                  onUpdate={onUpdateEvent}
                />
              ) : selectedReturnWarp ? (
                <ReturnRouteInspector route={selectedReturnWarp} maps={maps} onOpenSource={() => openSource(selectedReturnWarp)} />
              ) : (
                <Typography sx={{ fontSize: INSPECTOR_LABEL_SIZE, color: '#667383' }}>
                  Select an event to edit its properties.
                </Typography>
              )}
              {eventOrRoute && <SameTileLinks selected={eventOrRoute} events={events} returnRoutes={returnWarps} onSelect={onSelectEvent} />}
            </InspectorAccordion>

            <InspectorAccordion label="Game Start Properties" defaultExpanded>
              <GameStartEditor gameStart={gameStart} maps={maps} onUpdate={onUpdateGameStart} />
            </InspectorAccordion>

            <GameFlowSection
              {...gameFlow}
              maps={maps}
              activeMap={activeMap}
              activeEvents={events}
              tilesets={tilesets}
              objectTypes={objectTypes}
              enemyTypes={enemies.enemyTypes}
              gameStart={gameStart}
            />

            <InspectorAccordion label="Events" defaultExpanded>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                {events.length === 0 ? (
                  <Typography sx={{ fontSize: INSPECTOR_LABEL_SIZE, color: '#667383' }}>No events in this map</Typography>
                ) : events.map((event) => (
                  <Box key={event.id} sx={{ px: 1, py: INSPECTOR_ROW_Y, borderRadius: '6px', bgcolor: selectedEvent?.id === event.id ? 'rgba(93,158,255,0.12)' : 'transparent', '&:hover': { bgcolor: selectedEvent?.id === event.id ? 'rgba(93,158,255,0.14)' : 'rgba(255,255,255,0.035)' } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      {eventIcon(event.type)}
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
                      {eventSubtext(event, projectItems.items)}
                    </Typography>
                  </Box>
                ))}
                <ReturnRouteList routes={returnWarps} maps={maps} selectedId={selectedReturnWarp?.id ?? null} onSelect={onSelectEvent} />
              </Box>
            </InspectorAccordion>
          </>
        ) : null}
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

function eventIcon(type: MapEvent['type']) {
  if (type === 'npc') return <BoltIcon sx={{ fontSize: 12, color: '#EF9F27' }} />
  if (type === 'warp') return <WarpIcon titleAccess="Warp" sx={{ fontSize: 14, color: '#B5D4F4' }} />
  if (type === 'checkpoint') return <FlagRoundedIcon sx={{ fontSize: 12, color: '#C0DD97' }} />
  if (type === 'game_end') return <EmojiEventsOutlinedIcon sx={{ fontSize: 12, color: '#FAC775' }} />
  if (type === 'door') return <MeetingRoomIcon sx={{ fontSize: 12, color: '#85B7EB' }} />
  if (type === 'teleport') return <FlightTakeoffIcon sx={{ fontSize: 12, color: '#B5D4F4' }} />
  if (type === 'trigger') return <AdsClickIcon sx={{ fontSize: 12, color: '#C0DD97' }} />
  if (type === 'message') return <MessageIcon sx={{ fontSize: 12, color: '#B5D4F4' }} />
  if (type === 'item') return <Inventory2Icon sx={{ fontSize: 12, color: '#FAC775' }} />
  return <CodeIcon sx={{ fontSize: 12, color: '#97C459' }} />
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
  if (event.type === 'door') return 'door event'
  if (event.type === 'teleport' || event.type === 'warp') return 'warp'
  if (event.type === 'trigger') return 'trigger'
  if (event.type === 'message') return 'message'
  if (event.type === 'item') return 'item event'
  return 'script: custom handler'
}
