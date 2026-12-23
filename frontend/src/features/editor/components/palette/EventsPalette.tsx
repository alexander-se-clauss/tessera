import { Box } from '@mui/material'
import type { EventType } from '../../model/types'


type EventsPaletteProps = {
  selectedEventTypeForPlacement: EventType | null
  onSelectEventType: (eventType: EventType | null) => void
}

export function EventsPalette({ selectedEventTypeForPlacement, onSelectEventType }: EventsPaletteProps) {
  const events: Array<{ type: EventType; label: string }> = [
    { type: 'warp', label: 'Warp' },
    { type: 'trigger', label: 'Trigger' },
    { type: 'door', label: 'Door' },
    { type: 'item', label: 'Item' },
    { type: 'checkpoint', label: 'Checkpoint' },
    { type: 'npc', label: 'NPC' },
    { type: 'custom', label: 'Custom' },
  ]
  return (
    <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', gap: 1, px: 1.5 }}>
      {events.map((event) => {
        const selected = event.type === selectedEventTypeForPlacement
        return (
        <Box key={event.type} onClick={() => onSelectEventType(event.type)} sx={{ px: 1.25, py: 0.65, borderRadius: 1, cursor: 'pointer', fontSize: 12, color: selected ? '#d6dee8' : '#8f9baa', bgcolor: selected ? 'rgba(77,156,255,0.14)' : 'transparent', border: '1px solid', borderColor: selected ? 'rgba(77,156,255,0.45)' : 'rgba(255,255,255,0.07)' }}>
            {event.label}
          </Box>
        )
      })}
    </Box>
  )
}
