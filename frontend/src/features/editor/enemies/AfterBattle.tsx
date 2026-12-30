import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded'
import { Box, Button, Typography } from '@mui/material'
import { useState } from 'react'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { eventActivation } from '../model/eventActivation'
import type { MapEvent } from '../model/types'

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
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
        {existing.length > 0 ? 'A sound event runs when all enemies on this map are defeated.' : 'Other music can play once all enemies on this map are defeated.'}
      </Typography>
      {existing.map((event) => (
        <Button key={event.id} startIcon={<MusicNoteRoundedIcon sx={{ fontSize: 16 }} />} onClick={() => onOpen(event)} sx={dialogSecondaryButtonSx}>Open “{event.name}”</Button>
      ))}
      {existing.length === 0 && (
        <Button startIcon={<MusicNoteRoundedIcon sx={{ fontSize: 16 }} />} disabled={!areEventsLoaded || isCreating} onClick={() => void create()} sx={dialogSecondaryButtonSx}>
          Change music after battle
        </Button>
      )}
    </Box>
  )
}
