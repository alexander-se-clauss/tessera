import type { ListState } from '../hooks/useEditorSession'
import type { EnemyObstacle } from '../model/enemies'
import type { ProjectSounds } from '../model/soundCues'
import type { EnemyType, PlacedEnemy } from '../model/types'
import type { EnemyLook } from './enemyLooks'

/** Everything that the tab "Enemies" shows and changes, for the palette, the map and the inspector. */
export type EnemyEditing = {
  enemyTypes: EnemyType[]
  listState: ListState
  looks: ReadonlyMap<string, EnemyLook>
  /** Why an enemy of the open map cannot stand at its place. Empty in the other tabs. */
  obstacles: ReadonlyMap<string, EnemyObstacle>
  /** The type that the brush places. */
  chosenEnemyTypeId: string | null
  selectedEnemy: PlacedEnemy | null
  projectSounds: ProjectSounds
  onChoose: (enemyTypeId: string) => void
  onUpdate: (enemyId: string, changes: Partial<Omit<PlacedEnemy, 'id'>>) => void
  /** Opens the dialog, with this type if there is one. */
  onConfigure: (enemyTypeId?: string) => void
  onRetryLoad: () => void
}
