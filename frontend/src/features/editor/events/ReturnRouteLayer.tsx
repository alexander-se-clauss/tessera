import { Box } from '@mui/material'
import { WarpIcon } from '../components/WarpIcon'
import { cellKey } from '../model/mapCells'
import { MAP_CELL_DISPLAY_SIZE } from '../model/mapConstants'
import type { MapEvent } from '../model/types'

type ReturnRouteLayerProps = {
  /** From `returnWarp`, all on the open map. */
  routes: MapEvent[]
  /** The placed events of the map. */
  events: MapEvent[]
  map: { width: number; height: number }
  selectedId: number | null
}

/**
 * The arrival tiles of bidirectional warps, above the cells of the map. The cells below handle the mouse.
 * Unlike a placed event, a return route has a dashed frame. Next to a placed event, it is only a mark in the corner.
 */
export function ReturnRouteLayer({ routes, events, map, selectedId }: ReturnRouteLayerProps) {
  const eventCells = new Set(events.map(({ x, y }) => cellKey(x, y)))
  const byCell = new Map<string, MapEvent[]>()
  for (const route of routes) {
    if (route.x >= map.width || route.y >= map.height) continue
    const key = cellKey(route.x, route.y)
    byCell.set(key, [...(byCell.get(key) ?? []), route])
  }
  return (
    <Box data-testid="return-routes" sx={{ position: 'absolute', left: 0, top: 0, zIndex: 1, pointerEvents: 'none' }}>
      {[...byCell].map(([key, inCell]) => {
        const [{ x, y }] = inCell
        const isShared = eventCells.has(key)
        const isSelected = inCell.some(({ id }) => id === selectedId)
        const size = isShared ? 20 : MAP_CELL_DISPLAY_SIZE - 8
        return (
          <Box
            key={key} role="img" aria-label={`Return route at ${x}, ${y}`}
            sx={{
              position: 'absolute', width: size, height: size, boxSizing: 'border-box', display: 'grid', placeItems: 'center', borderRadius: '8px',
              border: isSelected ? '2px solid #5d9eff' : '2px dashed rgba(239,159,39,0.88)',
              ...(isShared && { borderWidth: 1 }),
              color: isSelected ? '#5d9eff' : '#EF9F27', bgcolor: 'rgba(12,17,23,0.72)',
            }}
            style={{ left: (x + 1) * MAP_CELL_DISPLAY_SIZE - size - (isShared ? 0 : 4), top: y * MAP_CELL_DISPLAY_SIZE + (isShared ? 0 : 4) }}
          >
            <WarpIcon sx={{ fontSize: isShared ? 14 : 22 }} />
          </Box>
        )
      })}
    </Box>
  )
}
