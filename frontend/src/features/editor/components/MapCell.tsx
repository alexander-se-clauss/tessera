import { Box } from '@mui/material'
import { memo } from 'react'
import type { DrawMode, EditorTab, MapObject, ObjectType, TileCell, Tileset } from '../model/types'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { currentStateDef } from '../model/objectSolidity'
import { cellSolidity } from '../model/solidity'
import { tileRenderSource } from '../model/tileRenderSource'
import { TileImage } from './TileImage'

/** What all cells have in common. These values must stay the same objects while painting. */
export type MapCellSettings = {
  tilesets: Tileset[]
  activeTab: EditorTab
  drawMode: DrawMode
  showGrid: boolean
  objectTypes: ObjectType[]
}

type CellTiles = Record<'background' | 'object' | 'foreground' | 'collision', TileCell | null>

type MapCellProps = MapCellSettings & CellTiles & {
  x: number
  y: number
  /** The objects that start in this cell. */
  objects: MapObject[]
  /** An object covers this cell, but may start in another one. */
  isCovered: boolean
  hasSolidObject: boolean
  hasEvent: boolean
  isSelected: boolean
  isAreaSelected: boolean
  isSpawn: boolean
  isTempEntry: boolean
  isHovered: boolean
  /** The selected and the hovered object, if they start in this cell. */
  selectedObjectId: string | null
  hoveredObjectId: string | null
  wiredObjectIds: ReadonlySet<string>
  backgroundOpacity: number
  objectOpacity: number
}

const isSameTile = (left: TileCell | null, right: TileCell | null) => (
  left === right || (left !== null && right !== null && left.tilesetId === right.tilesetId && left.tileIndex === right.tileIndex)
)

/** Compares tiles and objects by value, because loading the map again after a save creates new ones. */
function hasSameProps(previous: MapCellProps, next: MapCellProps) {
  const { background, object, foreground, collision, objects, ...others } = next
  return isSameTile(previous.background, background)
    && isSameTile(previous.object, object)
    && isSameTile(previous.foreground, foreground)
    && isSameTile(previous.collision, collision)
    && previous.objects.length === objects.length
    && previous.objects.every((candidate, index) => candidate === objects[index])
    && (Object.keys(others) as (keyof typeof others)[]).every((key) => previous[key] === others[key])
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
  x, y, background, object: objectTile, foreground, collision, objects, isCovered, hasSolidObject, hasEvent,
  tilesets, activeTab, drawMode, showGrid, objectTypes,
  isSelected, isAreaSelected, isSpawn, isTempEntry, isHovered,
  selectedObjectId, hoveredObjectId, wiredObjectIds, backgroundOpacity, objectOpacity,
}: MapCellProps) {
  const tileSource = background ? tileRenderSource(tilesets, background.tilesetId, background.tileIndex) : null
  const objectLayerSource = objectTile ? tileRenderSource(tilesets, objectTile.tilesetId, objectTile.tileIndex) : null
  const solidResult = activeTab === 'collision' ? cellSolidity({ background, foreground, collision }, hasSolidObject, tilesets) : null
  const showCellHover =
    isHovered &&
    (activeTab === 'background' ||
      activeTab === 'collision' ||
      (activeTab === 'objects' && isCovered) ||
      (activeTab === 'events' && hasEvent))

  return (
    <Box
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
      {objects.map((object) => {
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
              {/* An object that starts absent stays selectable. */}
              <TileImage source={objectSource} alt={objectType.name} opacity={currentStateDef(object, objectType)?.absent ? 0.4 : undefined} />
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
        {activeTab === 'events' && hasEvent ? (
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
}, hasSameProps)
