import { Box } from '@mui/material'
import { memo } from 'react'
import type { DrawMode, EditorTab, EntryPoint, GameMap, MapEvent, MapObject, ObjectType, SelectedCell, SpawnPoint, Tileset } from '../model/types'
import { findEventAt, findObjectAtCell, getCellDisplay, type normalizeSelectedArea } from '../model/utils'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { cellSolidity, findSolidObjectAtCell } from '../model/solidity'
import { tileRenderSource } from '../model/tileRenderSource'
import { TileImage } from './TileImage'

export type MapCellInputs = {
  tilesets: Tileset[]
  activeTab: EditorTab
  drawMode: DrawMode
  showGrid: boolean
  selectedCell: SelectedCell | null
  selectedObjectId: string | null
  events: MapEvent[]
  objectTypes: ObjectType[]
  spawnPoint: SpawnPoint | null
  temporaryEntryPoint: EntryPoint | null
  onCellMouseDown: (x: number, y: number) => void
  onCellHover: (x: number, y: number) => void
  onCellMouseUp: (x: number, y: number) => void
}

type MapCellProps = MapCellInputs & {
  activeMap: GameMap
  x: number
  y: number
  normalizedArea: ReturnType<typeof normalizeSelectedArea> | null
  isHovered: boolean
  /** The hovered object, if it starts in this cell. */
  hoveredObjectId: string | null
  wiredObjectIds: ReadonlySet<string>
  backgroundOpacity: number
  objectOpacity: number
}

const categoryColor = (category: string) => {
  if (category === 'item') return '#4caf50'
  if (category === 'hazard') return '#f44336'
  if (category === 'interactive') return '#ff9800'
  return '#2196f3'
}

function objectTileIndex(object: MapObject, objectType: ObjectType): number {
  if (object.properties.interaction?.type === 'door') {
    const stateName = object.properties.currentState === 'open' ? 'open' : 'closed'
    const sprite = object.properties.states?.[stateName]?.sprite
    if (sprite && Number.isFinite(sprite.tileIndex)) return sprite.tileIndex
  }
  const state = objectType.config.states?.find((candidate) => candidate.name === object.properties.currentState)
  return state?.tileIndex ?? objectType.config.visual.tileIndex
}

/** Renders only when its props change, because a map has thousands of cells. */
export const MapCell = memo(function MapCell({
  x, y, activeMap, tilesets, activeTab, drawMode, showGrid, selectedCell, normalizedArea,
  selectedObjectId, events, objectTypes, spawnPoint, temporaryEntryPoint,
  onCellMouseDown, onCellHover, onCellMouseUp,
  isHovered, hoveredObjectId, wiredObjectIds, backgroundOpacity, objectOpacity,
}: MapCellProps) {
  const display = getCellDisplay(activeMap, x, y, events)
  const topTile = display.background
  const eventAtCell = findEventAt(events, x, y)
  const tileSource = topTile ? tileRenderSource(tilesets, topTile.tilesetId, topTile.tileIndex) : null
  const objectLayerTile = display.object
  const objectLayerSource = objectLayerTile ? tileRenderSource(tilesets, objectLayerTile.tilesetId, objectLayerTile.tileIndex) : null
  const showCollisionOverlay = activeTab === 'collision'
  const solidObject = showCollisionOverlay ? findSolidObjectAtCell(activeMap.objects ?? [], objectTypes, tilesets, x, y) : null
  const solidResult = showCollisionOverlay ? cellSolidity(display, solidObject, tilesets) : null
  const isSelected = selectedCell?.x === x && selectedCell?.y === y
  const isAreaSelected = normalizedArea
    ? x >= normalizedArea.minX && x <= normalizedArea.maxX && y >= normalizedArea.minY && y <= normalizedArea.maxY
    : false
  const isSpawn = spawnPoint?.x === x && spawnPoint?.y === y
  const isTempEntry = temporaryEntryPoint?.x === x && temporaryEntryPoint?.y === y
  const objectsAtCell = (activeMap.objects ?? []).filter((object) => object.x === x && object.y === y)
  const objectAtCell = findObjectAtCell(activeMap.objects ?? [], objectTypes, x, y)
  const showCellHover =
    isHovered &&
    (activeTab === 'background' ||
      activeTab === 'collision' ||
      (activeTab === 'objects' && Boolean(objectAtCell)) ||
      (activeTab === 'events' && Boolean(eventAtCell)))

  return (
    <Box
      onMouseDown={(event) => {
        // On macOS, Ctrl+click opens the context menu.
        if (event.button !== 0 || event.ctrlKey) return
        onCellMouseDown(x, y)
      }}
      onMouseEnter={() => onCellHover(x, y)}
      onMouseUp={(event) => {
        if (event.button !== 0) return
        onCellMouseUp(x, y)
      }}
      onDragStart={(event) => event.preventDefault()}
      data-cx={x}
      data-cy={y}
      sx={{
        width: MAP_CELL_SIZE,
        height: MAP_CELL_SIZE,
        bgcolor: '#101820',
        borderRight: showGrid ? '0.5px solid rgba(255,255,255,0.05)' : 'none',
        borderBottom: showGrid ? '0.5px solid rgba(255,255,255,0.05)' : 'none',
        cursor: drawMode === 'select' ? 'default' : 'crosshair',
        position: 'relative',
        flexShrink: 0,
        outline: isSelected
          ? '2.5px solid rgba(55,138,221,0.9)'
          : isAreaSelected
            ? '2px solid rgba(55,138,221,0.72)'
            : showCellHover
              ? '1px solid rgba(55,138,221,0.4)'
              : 'none',
        outlineOffset: '-2px',
        zIndex: isSelected ? 2 : 'auto',
        boxShadow: isAreaSelected ? 'inset 0 0 0 999px rgba(55,138,221,0.14)' : 'none',
        '&:hover': { filter: drawMode === 'single' ? 'brightness(1.12)' : 'none' },
      }}
    >
      {tileSource ? (
        <TileImage source={tileSource} alt={`cell-${x}-${y}`} opacity={backgroundOpacity} />
      ) : null}
      {objectLayerSource ? (
        <TileImage source={objectLayerSource} alt={`obj-${x}-${y}`} opacity={objectOpacity} absolute />
      ) : null}
      {objectsAtCell.map((object) => {
        const objectType = objectTypes.find((candidate) => String(candidate.id) === String(object.objectTypeId))
        if (!objectType) return null
        const tileIndex = objectTileIndex(object, objectType)
        const objectSource = tileRenderSource(tilesets, objectType.tilesetId, tileIndex)
        const spanX = objectType.config.visual.spanX ?? objectType.spanX ?? 1
        const spanY = objectType.config.visual.spanY ?? objectType.spanY ?? 1
        const selected = selectedObjectId === object.id
        const hovered = hoveredObjectId === object.id
        return objectSource ? (
          <Box key={object.id} sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: objectOpacity }}>
            <Box
              sx={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: MAP_CELL_SIZE * spanX,
                height: MAP_CELL_SIZE * spanY,
              }}
            >
              <TileImage source={objectSource} alt={objectType.name} />
            </Box>
            {activeTab === 'objects' ? (
              <Box sx={{ position: 'absolute', top: 3, left: 3, width: 7, height: 7, borderRadius: '50%', bgcolor: categoryColor(objectType.category), boxShadow: '0 0 0 1px rgba(0,0,0,0.5)' }} />
            ) : null}
            {activeTab === 'objects' || selected ? (
              <Box sx={{ position: 'absolute', inset: 0, width: MAP_CELL_SIZE * spanX, height: MAP_CELL_SIZE * spanY, border: selected ? '2px solid #388bfd' : wiredObjectIds.has(object.id) ? '2px solid #e8a832' : hovered ? '1px solid rgba(56,139,253,0.6)' : '1px solid rgba(56,139,253,0.28)', pointerEvents: 'none' }} />
            ) : null}
          </Box>
        ) : null
      })}
      {solidResult ? (
        <Box
          sx={{
            position: 'absolute',
            ...(solidResult.tile?.metadata?.hitbox && solidResult.tileset ? {
              left: `${(solidResult.tile.metadata.hitbox.offsetX / solidResult.tileset.tileWidth) * 100}%`,
              top: `${(solidResult.tile.metadata.hitbox.offsetY / solidResult.tileset.tileHeight) * 100}%`,
              width: `${(solidResult.tile.metadata.hitbox.width / solidResult.tileset.tileWidth) * 100}%`,
              height: `${(solidResult.tile.metadata.hitbox.height / solidResult.tileset.tileHeight) * 100}%`,
            } : { inset: 0 }),
            bgcolor: 'rgba(220,50,50,0.46)',
            border: '1px solid rgba(255,92,92,0.62)',
            pointerEvents: 'none',
          }}
        />
      ) : null}
        {activeTab === 'events' && eventAtCell ? (
        <Box
          sx={{
            position: 'absolute',
            inset: 4,
            border: '2px solid rgba(239,159,39,0.88)',
            bgcolor: 'rgba(239,159,39,0.16)',
            pointerEvents: 'none',
          }}
        />
      ) : null}
      {isSpawn ? (
        <Box
          sx={{
            position: 'absolute',
            bottom: 2,
            left: 2,
            width: 14,
            height: 14,
            borderRadius: '3px',
            bgcolor: '#4caf50',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 9,
            fontWeight: 700,
            color: '#fff',
            pointerEvents: 'none',
            lineHeight: 1,
          }}
        >
          S
        </Box>
      ) : null}
      {isTempEntry ? (
        <Box
          sx={{
            position: 'absolute',
            bottom: 2,
            right: 2,
            width: 14,
            height: 14,
            borderRadius: '3px',
              bgcolor: '#EF9F27',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 9,
            fontWeight: 700,
            color: '#fff',
            pointerEvents: 'none',
            lineHeight: 1,
          }}
        >
          T
        </Box>
      ) : null}
    </Box>
  )
})
