import type { AudioReference } from './audioClips'
import { type ProjectSounds, resolveSound } from './soundCues'
import type { GameMap, MapGroup } from './types'

/** The song of a map while the player explores it: its own, the one of its group, or the one of the project. */
export function areaMusic(map: Pick<GameMap, 'mapGroupId' | 'music'>, groups: MapGroup[], sounds: ProjectSounds): AudioReference | null {
  const group = groups.find(({ id }) => id === map.mapGroupId)
  return resolveSound(sounds, 'areaMusic', map.music, group?.music)
}
