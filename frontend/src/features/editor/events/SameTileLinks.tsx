import { Box, ButtonBase, Typography } from '@mui/material'
import { EventTypeIcon } from '../components/EventTypeIcon'
import { InlineIcon } from '../components/IconLabel'
import { GAME_START_SELECTION } from '../model/editorSlice'
import type { EntryPoint, MapEvent } from '../model/types'

type SameTileLinksProps = {
  selected: MapEvent
  /** The placed events of the map. */
  events: MapEvent[]
  returnRoutes: MapEvent[]
  gameStart: EntryPoint | null
  onSelect: (id: number) => void
}

const linkSx = { px: 0.5, height: 24, borderRadius: '8px', fontSize: 12, color: '#5d9eff', '&:hover': { background: 'rgba(255,255,255,0.055)' }, '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }

/** Leads from an event to the return routes on its tile, and from a return route to everything else there. Both lead to Game Start. */
export function SameTileLinks({ selected, events, returnRoutes, gameStart, onSelect }: SameTileLinksProps) {
  const others = [...(selected.id < 0 ? events : []), ...returnRoutes]
    .filter(({ id, x, y }) => id !== selected.id && x === selected.x && y === selected.y)
  const isAtGameStart = gameStart?.mapId === selected.mapId && gameStart.x === selected.x && gameStart.y === selected.y
  if (others.length === 0 && !isAtGameStart) return null
  return (
    <Box role="group" aria-label="Also on this tile" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, mt: 1.5 }}>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Also on this tile:</Typography>
      {others.map(({ id, name, type }) => (
        <ButtonBase key={id} onClick={() => onSelect(id)} sx={linkSx}>
          <InlineIcon><EventTypeIcon type={type} /></InlineIcon>
          {id < 0 ? 'Return route' : name}
        </ButtonBase>
      ))}
      {isAtGameStart && <ButtonBase onClick={() => onSelect(GAME_START_SELECTION)} sx={linkSx}>Game Start</ButtonBase>}
    </Box>
  )
}
