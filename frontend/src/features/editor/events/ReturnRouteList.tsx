import { Box, ButtonBase, Typography } from '@mui/material'
import { WarpIcon } from '../components/WarpIcon'
import type { GameMap, MapEvent } from '../model/types'
import { warpDestination } from '../model/warp'
import { mapName, tileText } from './warpTexts'

type ReturnRouteListProps = {
  /** From `returnWarp`, all on the open map. */
  routes: MapEvent[]
  maps: GameMap[]
  selectedId: number | null
  onSelect: (id: number) => void
}

/** Lists where the bidirectional warps of all maps lead back from the open map. */
export function ReturnRouteList({ routes, maps, selectedId, onSelect }: ReturnRouteListProps) {
  return routes.map((route) => {
    const source = warpDestination(route.properties.destination)
    if (!source) return null
    const isSelected = route.id === selectedId
    return (
      <ButtonBase
        key={route.id}
        aria-pressed={isSelected}
        onClick={() => onSelect(route.id)}
        sx={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', gap: 0.75, px: 1, py: 0.75, borderRadius: '8px', textAlign: 'left',
          bgcolor: isSelected ? 'rgba(93,158,255,0.12)' : 'transparent',
          '&:hover, &.Mui-focusVisible': { bgcolor: isSelected ? 'rgba(93,158,255,0.14)' : 'rgba(255,255,255,0.045)' },
        }}
      >
        <WarpIcon sx={{ fontSize: 14, mt: '2px', flexShrink: 0, color: '#8f9baa' }} />
        <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <Typography component="span" sx={{ display: 'block', fontSize: 13 }}>Return to {mapName(maps, source.mapId)}</Typography>
          <Typography component="span" sx={{ display: 'block', fontSize: 11, color: '#667383' }}>{tileText(route)} · To {route.name}, {tileText(source)}</Typography>
        </Box>
      </ButtonBase>
    )
  })
}
