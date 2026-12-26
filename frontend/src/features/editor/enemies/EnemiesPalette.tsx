import { Box, ButtonBase } from '@mui/material'
import { FittedSpriteFrame } from '../components/actor-settings/SpriteFrameCanvas'
import { PaletteMessage } from '../components/palette/PaletteHint'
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
    <Box role="group" aria-label="Enemy types" sx={{ height: '100%', display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start', gap: 1, px: 1.5, py: 1.5, overflowY: 'auto', scrollbarWidth: 'thin' }}>
      {enemyTypes.map(({ id, name }) => {
        const isChosen = id === chosenEnemyTypeId
        return (
          <ButtonBase
            key={id} title={name} aria-label={name} aria-pressed={isChosen} onClick={() => onChoose(id)}
            sx={{
              width: 80, height: 72, px: 0.5, flexDirection: 'column', gap: 0.5, borderRadius: '10px', border: '1px solid',
              borderColor: isChosen ? 'rgba(93,158,255,0.35)' : 'rgba(255,255,255,0.035)',
              background: isChosen ? 'rgba(93,158,255,0.22)' : 'rgba(255,255,255,0.025)',
              '&:hover': { background: isChosen ? 'rgba(93,158,255,0.28)' : 'rgba(255,255,255,0.055)' },
              '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '-2px' },
            }}
          >
            <Box component="span" sx={{ width: 40, height: 40, display: 'grid', placeItems: 'center' }}><FittedSpriteFrame frame={looks.get(id)?.frames.down ?? null} size={40} /></Box>
            <Box component="span" sx={{ maxWidth: '100%', fontSize: 12, color: 'rgba(220,230,245,0.72)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Box>
          </ButtonBase>
        )
      })}
    </Box>
  )
}
