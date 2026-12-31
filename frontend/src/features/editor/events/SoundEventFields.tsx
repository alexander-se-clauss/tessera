import { PlacementHelp } from '../components/PlacementHelp'
import { MenuItem, TextField } from '@mui/material'
import { AudioClipPicker } from '../audio'
import type { AudioReference } from '../model/audioClips'
import type { SoundChoice } from '../model/soundCues'
import { type SoundActionKind, soundSetting } from '../model/soundEvent'

const ACTIONS: Record<SoundActionKind, string> = {
  effect: 'Play an effect',
  music: 'Change the music',
  restore: 'Back to the usual music',
}

const RESTORE_HINT = 'Ends the music of another sound event. The music of the fight or the map goes on.'
const MUSIC_HINT = 'Plays until another sound event changes it, the player leaves the map or the run ends.'

type SoundEventFieldsProps = {
  projectId: number
  properties: Record<string, unknown>
  onChange: (sound: { action: SoundActionKind; clip?: SoundChoice }) => void
}

/** What a sound event does. When it runs is edited as for other events. */
export function SoundEventFields({ projectId, properties, onChange }: SoundEventFieldsProps) {
  const { action, clip } = soundSetting(properties)
  const setClip = (next: SoundChoice | null) => onChange({ action, ...(next && { clip: next }) })
  return (
    <>
      <PlacementHelp label="sound action" detail={action === 'restore' ? RESTORE_HINT : action === 'music' ? MUSIC_HINT : undefined}>
        <TextField
          select label="Action" fullWidth value={action}
          // An effect is no music, so the clip does not fit to another action.
          onChange={({ target }) => onChange({ action: target.value as SoundActionKind })}
        >
          {Object.entries(ACTIONS).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
      </PlacementHelp>
      {action === 'effect' && <AudioClipPicker projectId={projectId} kind="effect" label="Effect" value={clip as AudioReference | null} onChange={setClip} />}
      {action === 'music' && <AudioClipPicker<SoundChoice> projectId={projectId} kind="music" label="Music" value={clip} hasOff onChange={setClip} />}
    </>
  )
}
