import { Box, Button, Typography } from '@mui/material'
import type { ObjectStateDef } from '../../model/types'
import { miniActionSx } from './tileset-editor/tilesetEditorStyles'

type ObjectStateSummaryProps = {
  stateDefs: ObjectStateDef[]
  hasTransitions: boolean
  /** Opens the tile in the tileset dialog. */
  onEdit: () => void
}

/** The states of an object, read-only. They are changed in the tileset. */
export function ObjectStateSummary({ stateDefs, hasTransitions, onEdit }: ObjectStateSummaryProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {stateDefs.map((state) => (
        <SummaryRow key={state.id} label={state.name} value={state.absent ? 'Absent' : state.collision === 'solid' ? 'Solid' : 'Passable'} />
      ))}
      {!hasTransitions ? <Typography sx={{ fontSize: 11, color: '#667383', mt: 0.5 }}>No transitions defined.</Typography> : null}
      <Button onClick={onEdit} sx={{ ...miniActionSx, alignSelf: 'flex-start', mt: 1 }}>Edit states in the tileset</Button>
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
