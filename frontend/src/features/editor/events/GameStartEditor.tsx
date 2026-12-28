import MapIcon from '@mui/icons-material/Map'
import { Box, Button, Typography } from '@mui/material'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { InlineIcon } from '../components/IconLabel'
import type { EntryPoint, GameMap } from '../model/types'
import { DirectionPicker } from '../sprites/components/DirectionPicker'

type GameStartEditorProps = {
  gameStart: EntryPoint | null
  maps: GameMap[]
  /** Null removes it. */
  onUpdate: (gameStart: EntryPoint | null) => void
}

/** Edits where the game starts. The project has one place for it, on any of its maps. */
export function GameStartEditor({ gameStart, maps, onUpdate }: GameStartEditorProps) {
  if (!gameStart) {
    return <Typography sx={{ fontSize: 12, color: '#667383' }}>Choose Game Start and click the tile where the player starts.</Typography>
  }
  const map = maps.find(({ id }) => id === gameStart.mapId)
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography sx={{ fontSize: 12, color: '#d6dee8' }}><InlineIcon><MapIcon /></InlineIcon>{map?.name ?? 'Missing map'} · col {gameStart.x}, row {gameStart.y}</Typography>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Start direction</Typography>
      <DirectionPicker selected={gameStart.facing ?? 'down'} onSelect={(facing) => onUpdate({ ...gameStart, facing })} status={() => 'ready'} />
      <Button onClick={() => onUpdate(null)} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', mt: 0.5 }}>Remove Game Start</Button>
    </Box>
  )
}
