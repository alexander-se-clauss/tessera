import { Box, Typography } from '@mui/material'
import type { ObjectStateDef, ObjectStateTransition, ObjectStateTransitionCondition } from '../../model/types'
import { itemLabel } from './gameplayItems'

const CONDITION_LABELS: Record<ObjectStateTransitionCondition, string> = {
  on_interact: 'On interact',
  on_touched: 'On touched',
  on_pushed: 'On pushed',
  on_trigger: 'On trigger',
}

/** The states and transitions of an object, read-only. They are changed in the tileset. */
export function ObjectStateSummary({ stateDefs, stateTransitions }: { stateDefs: ObjectStateDef[]; stateTransitions: ObjectStateTransition[] }) {
  const nameOf = (stateId: string) => stateDefs.find((state) => state.id === stateId)?.name ?? 'Unknown state'
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {stateDefs.map((state) => (
        <SummaryRow key={state.id} label={state.name} value={state.absent ? 'Absent' : state.collision === 'solid' ? 'Solid' : 'Passable'} />
      ))}
      <Typography sx={{ fontSize: 11, color: '#667383', mt: 0.5 }}>
        {stateTransitions.length ? 'Transitions' : 'No transitions defined.'}
      </Typography>
      {stateTransitions.map((transition) => (
        <SummaryRow
          key={transition.id}
          label={`${nameOf(transition.fromStateId)} → ${nameOf(transition.toStateId)}`}
          value={[CONDITION_LABELS[transition.condition], transition.requirement && itemLabel(transition.requirement.item)].filter(Boolean).join(', ')}
        />
      ))}
      <Typography sx={{ fontSize: 11, color: '#667383', mt: 0.5 }}>
        Change states and transitions in the tileset (Import tiles, tab States).
      </Typography>
    </Box>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, minWidth: 0 }}>
      <Typography noWrap sx={{ fontSize: 12, color: '#d6dee8' }}>{label}</Typography>
      <Typography noWrap sx={{ fontSize: 12, color: '#8f9baa', flexShrink: 0 }}>{value}</Typography>
    </Box>
  )
}
