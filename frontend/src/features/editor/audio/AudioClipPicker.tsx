import { Box, MenuItem, TextField } from '@mui/material'
import { BUNDLED_CLIPS, type AudioKind, type AudioReference, type PlayableClip } from '../model/audioClips'
import { SOUND_OFF, type SoundChoice } from '../model/soundCues'
import { useAudioClips } from './audioApi'
import { AuditionButton } from './AuditionButton'
import { useAudition } from './useAudition'

type AudioClipPickerProps<Choice extends SoundChoice> = {
  projectId: number
  kind: AudioKind
  label: string
  /** Null is no choice. */
  value: Choice | null
  /** The option for no choice. */
  emptyLabel?: string
  /** Offers to turn the sound off explicitly. */
  hasOff?: boolean
  /** The name of that option. */
  offLabel?: string
  /** What the empty option says if nothing plays. */
  silentText?: string
  /** Below a choice: what would play without it. */
  showsReplaced?: boolean
  /** What plays without a choice. Its name is shown with the empty option. */
  inherited?: AudioReference | null
  bundledClips?: PlayableClip[]
  onChange: (choice: Choice | null) => void
}

/** Chooses a clip of the project or a bundled one, and plays it. */
export function AudioClipPicker<Choice extends SoundChoice>({
  projectId, kind, label, value, emptyLabel = 'None', hasOff = false, offLabel = 'Off', silentText = 'silent', showsReplaced = false, inherited, bundledClips = BUNDLED_CLIPS, onChange,
}: AudioClipPickerProps<Choice>) {
  const { data: projectClips, isError } = useAudioClips(projectId)
  const audition = useAudition()
  const custom = (projectClips ?? []).filter((clip) => clip.kind === kind)
  const bundled = bundledClips.filter((clip) => clip.kind === kind)
  const find = (reference: string | null | undefined) => [...custom, ...bundled].find((clip) => clip.reference === reference) ?? null
  const isOff = value === SOUND_OFF
  const selected = find(value)
  const inheritedClip = find(inherited)
  const audible = value === null ? inheritedClip : selected
  const isMissing = value !== null && !isOff && !selected && (projectClips !== undefined || value.startsWith('bundled:'))
  const problem = isMissing ? 'This sound no longer exists. Choose another one.'
    : isError ? 'Could not load the sounds of the project.'
      : audible && audition.failed === audible.reference ? 'This browser cannot play the sound.' : undefined
  const emptyText = inherited === undefined ? emptyLabel : `${emptyLabel} (${inheritedClip?.name ?? (inherited === null ? silentText : 'missing sound')})`

  // The origin is part of each option, because a select makes every child selectable, also a heading.
  const option = ({ reference, name }: PlayableClip, origin?: string) => (
    <MenuItem key={reference} value={reference}>
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</Box>
      {origin && <Box component="span" sx={{ ml: 1.5, fontSize: 12, color: 'text.secondary' }}>{origin}</Box>}
    </MenuItem>
  )
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
      <TextField
        select label={label} value={value ?? ''} error={problem !== undefined} helperText={problem ?? (showsReplaced && value !== null ? `Instead of: ${emptyText}` : undefined)} sx={{ flex: 1, minWidth: 0 }}
        slotProps={{
          select: {
            displayEmpty: true,
            renderValue: () => (value === null ? emptyText : isOff ? offLabel : selected?.name ?? (isMissing ? 'Missing sound' : 'Loading…')),
          },
          inputLabel: { shrink: true },
        }}
        onChange={({ target }) => { audition.stop(); onChange((target.value || null) as Choice | null) }}
      >
        <MenuItem value="">{emptyText}</MenuItem>
        {(hasOff || isOff) && <MenuItem value={SOUND_OFF}>{offLabel}</MenuItem>}
        {value !== null && !isOff && !selected && <MenuItem value={value}>{isMissing ? 'Missing sound' : 'Loading…'}</MenuItem>}
        {custom.map((clip) => option(clip))}
        {bundled.map((clip) => option(clip, 'Included'))}
      </TextField>
      <AuditionButton clip={audible} audition={audition} />
    </Box>
  )
}
