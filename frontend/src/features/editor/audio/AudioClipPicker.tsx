import { Box, MenuItem, TextField } from '@mui/material'
import { BUNDLED_CLIPS, type AudioKind, type AudioReference, type PlayableClip } from '../model/audioClips'
import { useListAudioClipsQuery } from './audioApi'
import { AuditionButton } from './AuditionButton'
import { useAudition } from './useAudition'

type AudioClipPickerProps = {
  projectId: number
  kind: AudioKind
  label: string
  /** Null is no clip. */
  value: AudioReference | null
  /** The option for no clip. */
  emptyLabel?: string
  bundledClips?: PlayableClip[]
  onChange: (reference: AudioReference | null) => void
}

/** Chooses a clip of the project or a bundled one, and plays it. */
export function AudioClipPicker({ projectId, kind, label, value, emptyLabel = 'None', bundledClips = BUNDLED_CLIPS, onChange }: AudioClipPickerProps) {
  const { data: projectClips, isError } = useListAudioClipsQuery(projectId)
  const audition = useAudition()
  const custom = (projectClips ?? []).filter((clip) => clip.kind === kind)
  const bundled = bundledClips.filter((clip) => clip.kind === kind)
  const selected = [...custom, ...bundled].find(({ reference }) => reference === value) ?? null
  const isMissing = value !== null && !selected && (projectClips !== undefined || value.startsWith('bundled:'))
  const problem = isMissing ? 'This sound no longer exists. Choose another one.'
    : isError ? 'Could not load the sounds of the project.'
      : selected && audition.failed === selected.reference ? 'This browser cannot play the sound.' : undefined

  // The origin is part of each option, because a select makes every child selectable, also a heading.
  const option = ({ reference, name }: PlayableClip, origin?: string) => (
    <MenuItem key={reference} value={reference}>
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</Box>
      {origin && <Box component="span" sx={{ ml: 1.5, fontSize: 12, color: 'text.secondary' }}>{origin}</Box>}
    </MenuItem>
  )
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
      <TextField
        select label={label} value={value ?? ''} error={problem !== undefined} helperText={problem} sx={{ flex: 1, minWidth: 0 }}
        slotProps={{ select: { displayEmpty: true, renderValue: () => (value === null ? emptyLabel : selected?.name ?? (isMissing ? 'Missing sound' : 'Loading…')) }, inputLabel: { shrink: true } }}
        onChange={({ target }) => { audition.stop(); onChange(target.value || null) }}
      >
        <MenuItem value="">{emptyLabel}</MenuItem>
        {value !== null && !selected && <MenuItem value={value}>{isMissing ? 'Missing sound' : 'Loading…'}</MenuItem>}
        {custom.map((clip) => option(clip))}
        {bundled.map((clip) => option(clip, 'Included'))}
      </TextField>
      <AuditionButton clip={selected} audition={audition} />
    </Box>
  )
}
