import AddIcon from '@mui/icons-material/Add'
import BackIcon from '@mui/icons-material/ArrowBack'
import ForwardIcon from '@mui/icons-material/ArrowForward'
import DeleteIcon from '@mui/icons-material/Delete'
import { Box, Button } from '@mui/material'
import { entryProblem } from '../../model/enemyAttacks'
import type { SpriteAction } from '../../model/spriteActions'
import type { EnemyAttack } from '../../model/types'
import { StepCanvas } from '../../sprites/components/action/StepCanvas'
import { Timeline } from '../../sprites/components/inspector/Timeline'
import { fitScale } from '../../sprites/utils/frameGeometry'
import { ProblemMark } from '../ProblemMark'
import { type AttackEntry, attackLimits, canRemoveEntry, insertEntry, moveInList, newAction, newPause, removeEntry } from './attackDraft'
import { HeaderButton } from './HeaderButton'
import type { AttackPreviewState } from './useAttackPreview'

const THUMB_SIZE = { width: 44, height: 44 }
const addSx = { height: 24, minWidth: 0, px: 0.75, fontSize: 12, color: '#8b949e', '& .MuiButton-startIcon': { mr: 0.25 } }

type SequenceTimelineProps = {
  attack: EnemyAttack
  entryIndex: number
  actions: SpriteAction[]
  spriteIds: ReadonlySet<number>
  attackPreview: AttackPreviewState
  onSelect: (index: number) => void
  /** With the entry that is selected afterwards. */
  onChange: (sequence: AttackEntry[], entryIndex: number) => void
}

/** The actions and pauses of an attack, in their order. */
export function SequenceTimeline({ attack: { sequence }, entryIndex, actions, spriteIds, attackPreview, onSelect, onChange }: SequenceTimelineProps) {
  const { preview: { scene }, sequence: { canPlay, isPlaying, played, togglePlay }, thumbnails } = attackPreview
  const { width, height } = scene.baseFrame
  const scale = fitScale({ width: width * 3, height: height * 3 }, THUMB_SIZE)
  const isFull = sequence.length >= attackLimits.entries
  const canRemove = canRemoveEntry(sequence, entryIndex)
  const add = (entry: AttackEntry) => onChange(insertEntry(sequence, entryIndex, entry), entryIndex + 1)
  const move = (offset: -1 | 1) => onChange(moveInList(sequence, entryIndex, offset), entryIndex + offset)

  const items = sequence.map((entry, index) => {
    if (entry.type === 'pause') {
      return { key: index, label: `Entry ${index + 1}: Pause`, content: <Box component="span" sx={{ fontSize: 11, lineHeight: 1.3 }}>Pause<br />{entry.duration} ms</Box> }
    }
    const step = thumbnails[index]
    const isBroken = entryProblem(entry, actions, spriteIds) !== null
    return {
      key: index,
      label: `Entry ${index + 1}: ${actions.find(({ id }) => id === entry.spriteActionId)?.name ?? 'Missing animation'}`,
      content: isBroken ? <ProblemMark problem="repair" /> : step ? <StepCanvas {...scene} step={step} scale={scale} /> : '–',
    }
  })

  return (
    <Timeline
      title="Sequence" subject="sequence" itemName="entry" items={items}
      selectedIndex={played?.entryIndex ?? entryIndex}
      isPlaying={isPlaying} onTogglePlay={togglePlay} onSelect={onSelect}
      canPlay={canPlay} playHint="Every action needs steps for this direction"
      headerActions={(
        <>
          <Button size="small" startIcon={<AddIcon sx={{ fontSize: 14 }} />} disabled={isFull || actions.length === 0} onClick={() => add(newAction(actions[0]))} sx={addSx}>Add action</Button>
          <Button size="small" startIcon={<AddIcon sx={{ fontSize: 14 }} />} disabled={isFull} onClick={() => add(newPause())} sx={addSx}>Add pause</Button>
          <HeaderButton label="Move entry back" disabled={entryIndex === 0} onClick={() => move(-1)}><BackIcon sx={{ fontSize: 16 }} /></HeaderButton>
          <HeaderButton label="Move entry forward" disabled={entryIndex >= sequence.length - 1} onClick={() => move(1)}><ForwardIcon sx={{ fontSize: 16 }} /></HeaderButton>
          <HeaderButton
            label="Delete entry" hint={canRemove ? undefined : 'An attack needs at least one action'} disabled={!canRemove}
            onClick={() => onChange(removeEntry(sequence, entryIndex), Math.max(0, entryIndex - 1))}
          >
            <DeleteIcon sx={{ fontSize: 16 }} />
          </HeaderButton>
        </>
      )}
    />
  )
}
