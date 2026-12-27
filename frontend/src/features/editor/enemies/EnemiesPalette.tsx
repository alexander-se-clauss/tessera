import { FittedSpriteFrame } from '../components/actor-settings/SpriteFrameCanvas'
import { PaletteMessage } from '../components/palette/PaletteHint'
import { PaletteTile, PaletteTiles } from '../components/palette/PaletteTiles'
import type { ListState } from '../hooks/useEditorSession'
import type { EnemyType } from '../model/types'
import type { EnemyLook } from './enemyLooks'

type EnemiesPaletteProps = {
  enemyTypes: EnemyType[]
  listState: ListState
  looks: ReadonlyMap<string, EnemyLook>
  chosenEnemyTypeId: string | null
  onChoose: (enemyTypeId: string) => void
  onConfigure: () => void
  onRetryLoad: () => void
}

/** The enemy types that the brush can place. */
export function EnemiesPalette({ enemyTypes, listState, looks, chosenEnemyTypeId, onChoose, onConfigure, onRetryLoad }: EnemiesPaletteProps) {
  if (listState === 'loading') return null
  if (listState === 'failed') return <PaletteMessage isError text="Could not load the enemies." action={{ label: 'Try again', onClick: onRetryLoad }} />
  if (enemyTypes.length === 0) return <PaletteMessage text="This project has no enemies yet." action={{ label: 'Configure enemies', onClick: onConfigure }} />
  return (
    <PaletteTiles label="Enemy types">
      {enemyTypes.map(({ id, name }) => (
        <PaletteTile
          key={id} name={name} title={name} isChosen={id === chosenEnemyTypeId} onChoose={() => onChoose(id)}
          picture={<FittedSpriteFrame frame={looks.get(id)?.frames.down ?? null} size={40} />}
        />
      ))}
    </PaletteTiles>
  )
}
