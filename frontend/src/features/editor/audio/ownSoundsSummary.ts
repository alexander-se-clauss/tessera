import type { ProjectSounds } from '../model/soundCues'

/** For the header of a closed group. */
export function ownSoundsSummary(value: ProjectSounds | null | undefined): string {
  const count = Object.keys(value ?? {}).length
  return count === 0 ? 'Project defaults' : `${count} own`
}
