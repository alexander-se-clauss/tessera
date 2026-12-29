import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded'
import BoltRoundedIcon from '@mui/icons-material/BoltRounded'
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded'
import FlagRoundedIcon from '@mui/icons-material/FlagRounded'
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import SportsScoreRoundedIcon from '@mui/icons-material/SportsScoreRounded'
import { Box } from '@mui/material'
import type { ReactNode } from 'react'
import type { EventTool } from '../../model/types'
import { WarpIcon } from '../WarpIcon'
import { PaletteTile, PaletteTiles } from './PaletteTiles'

type EventsPaletteProps = {
  /** Without named phases, the story cannot advance. */
  hasStory: boolean
  selectedEventTypeForPlacement: EventTool | null
  onSelectEventType: (eventType: EventTool | null) => void
}

const eventTools: Array<{ type: EventTool; label: string; icon: ReactNode }> = [
  { type: 'game_start', label: 'Game Start', icon: <PlayArrowRoundedIcon /> },
  { type: 'warp', label: 'Warp', icon: <WarpIcon /> },
  { type: 'trigger', label: 'Trigger', icon: <BoltRoundedIcon /> },
  { type: 'checkpoint', label: 'Checkpoint', icon: <FlagRoundedIcon /> },
  { type: 'message', label: 'Message', icon: <ChatBubbleRoundedIcon /> },
  { type: 'sound', label: 'Sound', icon: <MusicNoteRoundedIcon /> },
  { type: 'advance_story', label: 'Story', icon: <AutoStoriesRoundedIcon /> },
  { type: 'game_end', label: 'Game End', icon: <SportsScoreRoundedIcon /> },
]

const iconSx = { display: 'flex', color: 'rgba(220,230,245,0.72)', '& svg': { fontSize: 28 } }

/** The events that the brush can place. */
export function EventsPalette({ hasStory, selectedEventTypeForPlacement, onSelectEventType }: EventsPaletteProps) {
  return (
    <PaletteTiles label="Event types">
      {eventTools.filter(({ type }) => hasStory || type !== 'advance_story').map(({ type, label, icon }) => (
        <PaletteTile key={type} name={label} picture={<Box component="span" sx={iconSx}>{icon}</Box>} isChosen={type === selectedEventTypeForPlacement} onChoose={() => onSelectEventType(type)} />
      ))}
    </PaletteTiles>
  )
}
