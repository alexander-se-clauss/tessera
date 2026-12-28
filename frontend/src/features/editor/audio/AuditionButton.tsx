import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import StopRoundedIcon from '@mui/icons-material/StopRounded'
import { IconButton, Tooltip } from '@mui/material'
import type { PlayableClip } from '../model/audioClips'
import type { Audition } from './useAudition'

/** Plays or stops a clip. Without one, it is disabled and keeps its space. */
export function AuditionButton({ clip, audition }: { clip: PlayableClip | null; audition: Audition }) {
  const isPlaying = clip !== null && audition.playing === clip.reference
  const action = isPlaying ? 'Stop' : 'Play'
  return (
    <Tooltip title={clip ? action : ''} describeChild>
      <span>
        <IconButton
          size="small" disabled={!clip} aria-label={clip ? `${action} ${clip.name}` : 'Play sound'}
          onClick={() => { if (clip) audition.toggle(clip) }}
          sx={{ width: 34, height: 34, borderRadius: '10px', color: isPlaying ? 'primary.main' : '#8b949e' }}
        >
          {isPlaying ? <StopRoundedIcon sx={{ fontSize: 20 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 20 }} />}
        </IconButton>
      </span>
    </Tooltip>
  )
}
