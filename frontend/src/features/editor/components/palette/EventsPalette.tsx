import BoltRoundedIcon from '@mui/icons-material/BoltRounded'
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded'
import CycloneRoundedIcon from '@mui/icons-material/CycloneRounded'
import FlagRoundedIcon from '@mui/icons-material/FlagRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import SportsScoreRoundedIcon from '@mui/icons-material/SportsScoreRounded'
import { Box, Tooltip } from '@mui/material'
import type { ReactNode } from 'react'
import type { EventTool } from '../../model/types'
import { EditorToolbarButton } from '../EditorToolbar'

type EventsPaletteProps = {
  selectedEventTypeForPlacement: EventTool | null
  onSelectEventType: (eventType: EventTool | null) => void
}

const eventTools: Array<{ type: EventTool; label: string; icon: ReactNode }> = [
  { type: 'game_start', label: 'Game Start', icon: <PlayArrowRoundedIcon /> },
  { type: 'warp', label: 'Warp', icon: <CycloneRoundedIcon /> },
  { type: 'trigger', label: 'Trigger', icon: <BoltRoundedIcon /> },
  { type: 'checkpoint', label: 'Checkpoint', icon: <FlagRoundedIcon /> },
  { type: 'message', label: 'Message', icon: <ChatBubbleRoundedIcon /> },
  { type: 'game_end', label: 'Game End', icon: <SportsScoreRoundedIcon /> },
]

/** The events that the brush can place. */
export function EventsPalette({ selectedEventTypeForPlacement, onSelectEventType }: EventsPaletteProps) {
  return (
    <Box role="group" aria-label="Event types" sx={{ height: '100%', display: 'flex', alignItems: 'center', gap: 1, px: 1.5 }}>
      {eventTools.map(({ type, label, icon }) => {
        const selected = type === selectedEventTypeForPlacement
        return (
          <Tooltip key={type} title={label} describeChild>
            <Box sx={{ display: 'inline-flex' }}>
              <EditorToolbarButton icon={icon} label={label} active={selected} pressed={selected} onClick={() => onSelectEventType(type)} />
            </Box>
          </Tooltip>
        )
      })}
    </Box>
  )
}
