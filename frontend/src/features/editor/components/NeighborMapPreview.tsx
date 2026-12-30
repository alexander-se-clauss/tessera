import { Box } from '@mui/material'
import type { NeighborSide } from '../model/mapNeighbors'
import type { GameMap, Tileset } from '../model/types'
import { getCellDisplay } from '../model/utils'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { tileRenderSource } from '../model/tileRenderSource'
import { TileImage } from './TileImage'

export const NEIGHBOR_PREVIEW_TILES = 3
const NEIGHBOR_PREVIEW_OPACITY = 0.34

/** Fades out away from the open map. A corner fades in both directions. */
function fadeOf(side: NeighborSide) {
  return [
    side.includes('west') && 'linear-gradient(90deg, transparent 0%, black 42%, black 100%)',
    side.includes('east') && 'linear-gradient(90deg, black 0%, black 58%, transparent 100%)',
    side.includes('north') && 'linear-gradient(180deg, transparent 0%, black 42%, black 100%)',
    side.includes('south') && 'linear-gradient(180deg, black 0%, black 58%, transparent 100%)',
  ].filter(Boolean).join(', ')
}

/** The columns or rows next to the open map, or all of them if the map lies beside it on the other axis. */
function visibleRange(size: number, isBefore: boolean, isAfter: boolean) {
  const start = isBefore ? Math.max(0, size - NEIGHBOR_PREVIEW_TILES) : 0
  const end = isAfter ? Math.min(size, NEIGHBOR_PREVIEW_TILES) : size
  return Array.from({ length: Math.max(0, end - start) }, (_, index) => start + index)
}

export function NeighborMapPreview({
  map,
  tilesets,
  side,
  sx,
  onSelectMap,
}: {
  map: GameMap
  tilesets: Tileset[]
  side: NeighborSide
  sx: Record<string, number>
  onSelectMap?: (mapId: number) => void
}) {
  const cols = visibleRange(map.width, side.includes('west'), side.includes('east'))
  const rows = visibleRange(map.height, side.includes('north'), side.includes('south'))
  const fade = fadeOf(side)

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
        maskImage: fade,
        maskComposite: 'intersect',
        WebkitMaskImage: fade,
        WebkitMaskComposite: 'source-in',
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
