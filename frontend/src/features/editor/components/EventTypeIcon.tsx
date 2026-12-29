import AdsClickIcon from '@mui/icons-material/AdsClick'
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded'
import BoltIcon from '@mui/icons-material/Bolt'
import CodeIcon from '@mui/icons-material/Code'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import FlagRoundedIcon from '@mui/icons-material/FlagRounded'
import FlightTakeoffIcon from '@mui/icons-material/FlightTakeoff'
import Inventory2Icon from '@mui/icons-material/Inventory2'
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom'
import MessageIcon from '@mui/icons-material/Message'
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded'
import type { MapEvent } from '../model/types'
import { WarpIcon } from './WarpIcon'

/** The type of a placed event, in lists and options. */
export function EventTypeIcon({ type }: { type: MapEvent['type'] }) {
  if (type === 'npc') return <BoltIcon sx={{ fontSize: 12, color: '#EF9F27' }} />
  if (type === 'warp') return <WarpIcon sx={{ fontSize: 14, color: '#B5D4F4' }} />
  if (type === 'checkpoint') return <FlagRoundedIcon sx={{ fontSize: 12, color: '#C0DD97' }} />
  if (type === 'advance_story') return <AutoStoriesRoundedIcon sx={{ fontSize: 12, color: '#FAC775' }} />
  if (type === 'game_end') return <EmojiEventsOutlinedIcon sx={{ fontSize: 12, color: '#FAC775' }} />
  if (type === 'door') return <MeetingRoomIcon sx={{ fontSize: 12, color: '#85B7EB' }} />
  if (type === 'teleport') return <FlightTakeoffIcon sx={{ fontSize: 12, color: '#B5D4F4' }} />
  if (type === 'trigger') return <AdsClickIcon sx={{ fontSize: 12, color: '#C0DD97' }} />
  if (type === 'message') return <MessageIcon sx={{ fontSize: 12, color: '#B5D4F4' }} />
  if (type === 'sound') return <MusicNoteRoundedIcon sx={{ fontSize: 12, color: '#FAC775' }} />
  if (type === 'item') return <Inventory2Icon sx={{ fontSize: 12, color: '#FAC775' }} />
  return <CodeIcon sx={{ fontSize: 12, color: '#97C459' }} />
}
