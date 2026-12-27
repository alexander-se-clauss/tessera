import { FittedSpriteFrame } from '../components/actor-settings/SpriteFrameCanvas'
import { PaletteMessage } from '../components/palette/PaletteHint'
import { PaletteTile, PaletteTiles } from '../components/palette/PaletteTiles'
import type { NpcEditing } from './types'

type NpcsPaletteProps = Pick<NpcEditing, 'listState' | 'looks' | 'chosenSpriteId' | 'onChoose' | 'onImportSprite' | 'onRetryLoad'>

/** The sprites that the brush can place as an NPC. */
export function NpcsPalette({ listState, looks, chosenSpriteId, onChoose, onImportSprite, onRetryLoad }: NpcsPaletteProps) {
  if (listState === 'loading') return null
  if (listState === 'failed') return <PaletteMessage isError text="Could not load the sprites." action={{ label: 'Try again', onClick: onRetryLoad }} />
  if (looks.size === 0) return <PaletteMessage text="An NPC needs a sprite. This project has none yet." action={{ label: 'Import sprite', onClick: onImportSprite }} />
  return (
    <PaletteTiles label="Sprites for NPCs">
      {[...looks.values()].map(({ id, name, frames }) => (
        <PaletteTile
          key={id} name={name} title={name} isChosen={id === chosenSpriteId} onChoose={() => onChoose(id)}
          picture={<FittedSpriteFrame frame={frames.down} size={40} />}
        />
      ))}
    </PaletteTiles>
  )
}
