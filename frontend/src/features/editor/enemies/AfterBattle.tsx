import { PlacementHelp } from '../components/PlacementHelp'
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded'
import { Box, Button } from '@mui/material'
import { useState } from 'react'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { eventActivation } from '../model/eventActivation'
import type { MapEvent } from '../model/types'

const musicButtonSx: typeof dialogSecondaryButtonSx = {
  ...dialogSecondaryButtonSx, px: 1, fontSize: 13, minHeight: 36, height: 'auto', overflowWrap: 'anywhere',
}

type AfterBattleProps = {
  /** All events of the map. */
  events: MapEvent[]
  areEventsLoaded: boolean
  onCreate: () => Promise<void>
  onOpen: (event: MapEvent) => void
}

/** The way to a sound event for the defeat of the last enemy, or to the ones that the map already has. */
export function AfterBattle({ events, areEventsLoaded, onCreate, onOpen }: AfterBattleProps) {
  const [isCreating, setIsCreating] = useState(false)
  const existing = events.filter(({ type, properties }) => type === 'sound' && eventActivation(properties) === 'on_all_defeated')
  const create = async () => {
    setIsCreating(true)
    await onCreate()
    setIsCreating(false)
  }
  return (
    <PlacementHelp label="music after battle" detail={existing.length > 0 ? 'A sound event runs when all enemies on this map are defeated.' : 'Other music can play once all enemies on this map are defeated.'}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {existing.map((event) => (
          <Button key={event.id} startIcon={<MusicNoteRoundedIcon sx={{ fontSize: 16 }} />} onClick={() => onOpen(event)} fullWidth sx={musicButtonSx}>Open “{event.name}”</Button>
        ))}
        {existing.length === 0 && (
          <Button startIcon={<MusicNoteRoundedIcon sx={{ fontSize: 16 }} />} disabled={!areEventsLoaded || isCreating} onClick={() => void create()} fullWidth sx={musicButtonSx}>
            Change music after battle
          </Button>
        )}
      </Box>
    </PlacementHelp>
  )
}
