import { Box } from '@mui/material'
import type { GameMap, Tileset } from '../model/types'
import { getCellDisplay } from '../model/utils'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { tileRenderSource } from '../model/tileRenderSource'
import { TileImage } from './TileImage'

export const NEIGHBOR_PREVIEW_TILES = 3
const NEIGHBOR_PREVIEW_OPACITY = 0.34

export function NeighborMapPreview({
  map,
  tilesets,
  side,
  sx,
  onSelectMap,
}: {
  map: GameMap
  tilesets: Tileset[]
  side: 'west' | 'east' | 'north' | 'south'
  sx: Record<string, number>
  onSelectMap?: (mapId: number) => void
}) {
  const startX = side === 'west' ? Math.max(0, map.width - NEIGHBOR_PREVIEW_TILES) : 0
  const endX = side === 'east' ? Math.min(map.width, NEIGHBOR_PREVIEW_TILES) : side === 'west' ? map.width : map.width
  const startY = side === 'north' ? Math.max(0, map.height - NEIGHBOR_PREVIEW_TILES) : 0
  const endY = side === 'south' ? Math.min(map.height, NEIGHBOR_PREVIEW_TILES) : side === 'north' ? map.height : map.height
  const cols = Array.from({ length: Math.max(0, endX - startX) }, (_, index) => startX + index)
  const rows = Array.from({ length: Math.max(0, endY - startY) }, (_, index) => startY + index)

  return (
    <Box
      onClick={() => onSelectMap?.(map.id)}
      sx={{
        position: 'absolute',
        overflow: 'hidden',
        opacity: NEIGHBOR_PREVIEW_OPACITY,
        filter: 'saturate(0.72)',
        pointerEvents: onSelectMap ? 'auto' : 'none',
        cursor: onSelectMap ? 'pointer' : 'default',
        maskImage: side === 'west'
          ? 'linear-gradient(90deg, transparent 0%, black 42%, black 100%)'
          : side === 'east'
            ? 'linear-gradient(90deg, black 0%, black 58%, transparent 100%)'
            : side === 'north'
              ? 'linear-gradient(180deg, transparent 0%, black 42%, black 100%)'
              : 'linear-gradient(180deg, black 0%, black 58%, transparent 100%)',
        WebkitMaskImage: side === 'west'
          ? 'linear-gradient(90deg, transparent 0%, black 42%, black 100%)'
          : side === 'east'
            ? 'linear-gradient(90deg, black 0%, black 58%, transparent 100%)'
            : side === 'north'
              ? 'linear-gradient(180deg, transparent 0%, black 42%, black 100%)'
              : 'linear-gradient(180deg, black 0%, black 58%, transparent 100%)',
        ...sx,
      }}
    >
      <Box sx={{ display: 'inline-flex', flexDirection: 'column' }}>
        {rows.map((y) => (
          <Box key={y} sx={{ display: 'flex' }}>
            {cols.map((x) => {
              const display = getCellDisplay(map, x, y, [])
              const source = display.background ? tileRenderSource(tilesets, display.background.tilesetId, display.background.tileIndex) : null
              return (
                <Box key={`${x}-${y}`} sx={{ width: MAP_CELL_SIZE, height: MAP_CELL_SIZE, bgcolor: '#101820', flexShrink: 0 }}>
                  {source ? <TileImage source={source} alt={`${map.name}-${x}-${y}`} opacity={1} /> : null}
                </Box>
              )
            })}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
