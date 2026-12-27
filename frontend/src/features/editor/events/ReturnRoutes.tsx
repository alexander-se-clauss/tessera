import { Box, ButtonBase, Typography } from '@mui/material'
import KeyboardReturnIcon from '@mui/icons-material/KeyboardReturnRounded'
import { useEventsOfMaps } from '../hooks/useEventsOfMaps'
import { returnWarp } from '../model/warp'
import type { GameMap, MapEvent } from '../model/types'

type ReturnRoutesProps = {
  mapId: number
  /** Of the map, with unsaved changes. */
  events: MapEvent[]
  maps: GameMap[]
  /** Opens the bidirectional warp that a return route belongs to. */
  onShow: (place: { mapId: number; eventId: number }) => void
}

/** Lists where the bidirectional warps of all maps lead back from this map. The routes are changed only in their warp. */
export function ReturnRoutes({ mapId, events, maps, onShow }: ReturnRoutesProps) {
  const { events: eventsByMap } = useEventsOfMaps(maps.map(({ id }) => id).sort((a, b) => a - b))
  const allEvents = maps.flatMap(({ id }) => (id === mapId ? events : eventsByMap.get(id) ?? []))
  return allEvents.map((source) => {
    const back = returnWarp(source)
    if (back?.mapId !== mapId) return null
    return (
      <ButtonBase
        key={source.id}
        onClick={() => onShow({ mapId: source.mapId, eventId: source.id })}
        sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', gap: 0.75, px: 1, py: 0.75, borderRadius: '6px', textAlign: 'left', '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(255,255,255,0.045)' } }}
      >
        <KeyboardReturnIcon sx={{ fontSize: 12, mt: '2px', flexShrink: 0, color: '#97C459' }} />
        <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#d6dee8' }}>
            Return to {maps.find(({ id }) => id === source.mapId)?.name}
          </Typography>
          <Typography component="span" sx={{ display: 'block', fontSize: 11, color: '#667383' }}>
            col {back.x}, row {back.y} · Edit in {source.name}, col {source.x}, row {source.y}
          </Typography>
        </Box>
      </ButtonBase>
    )
  })
}
