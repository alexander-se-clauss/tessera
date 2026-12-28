import { Box } from '@mui/material'
import { type ProjectSounds, type SoundCue, withSound } from '../model/soundCues'
import type { Project } from '../model/types'
import { SoundChoiceField } from './SoundChoiceField'

export type SoundProject = Pick<Project, 'id' | 'sounds'>

type OwnSoundFieldsProps = {
  project: SoundProject
  /** The sounds that can be replaced here. */
  cues: SoundCue[]
  value: ProjectSounds | null | undefined
  onChange: (sounds: ProjectSounds) => void
}

/** The sounds that something, such as an enemy type, has instead of the ones of the project. */
export function OwnSoundFields({ project, cues, value, onChange }: OwnSoundFieldsProps) {
  const sounds = value ?? {}
  return (
    // The first label is in the frame of its field and needs a distance from what is above.
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 1 }}>
      {cues.map((cue) => (
        <SoundChoiceField key={cue} projectId={project.id} cue={cue} value={sounds[cue]} projectSounds={project.sounds} onChange={(choice) => onChange(withSound(sounds, cue, choice))} />
      ))}
    </Box>
  )
}
