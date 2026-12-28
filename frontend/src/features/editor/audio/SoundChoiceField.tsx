import type { PlayableClip } from '../model/audioClips'
import { resolveSound, SOUND_CUES, type ProjectSounds, type SoundChoice, type SoundCue } from '../model/soundCues'
import { AudioClipPicker } from './AudioClipPicker'

type SoundChoiceFieldProps = {
  projectId: number
  cue: SoundCue
  /** By default, the name of the cue. */
  label?: string
  /** The choice of this place. Null uses the one of the project. */
  value: SoundChoice | null | undefined
  projectSounds: ProjectSounds
  bundledClips?: PlayableClip[]
  onChange: (choice: SoundChoice | null) => void
}

/** A sound that replaces the one of the project in a single place: project default, off or an own clip. */
export function SoundChoiceField({ projectId, cue, label, value, projectSounds, bundledClips, onChange }: SoundChoiceFieldProps) {
  const { kind, label: cueLabel } = SOUND_CUES.find(({ id }) => id === cue)!
  return (
    <AudioClipPicker<SoundChoice>
      projectId={projectId} kind={kind} label={label ?? cueLabel} value={value ?? null} bundledClips={bundledClips}
      emptyLabel="Project default" inherited={resolveSound(projectSounds, cue)} hasOff onChange={onChange}
    />
  )
}
