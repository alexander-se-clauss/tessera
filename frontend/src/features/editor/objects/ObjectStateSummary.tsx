import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { ObjectStateDef, Tileset } from '../model/types'
import { IconLabel } from '../components/IconLabel'
import { miniActionSx } from '../components/miniActionSx'
import { StatePicture } from '../components/TilePicture'

type ObjectStateSummaryProps = {
  stateDefs: ObjectStateDef[]
  /** The one with the tiles of the states. */
  tileset: Tileset | undefined
  hasTransitions: boolean
  /** Opens the tile in the tileset dialog. */
  onEdit: () => void
}

/** The states of an object, read-only. They are changed in the tileset. */
export function ObjectStateSummary({ stateDefs, tileset, hasTransitions, onEdit }: ObjectStateSummaryProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {stateDefs.map((state) => (
        <SummaryRow key={state.id} label={state.name} icon={<StatePicture state={state} tileset={tileset} size={16} />} value={state.absent ? 'Absent' : state.collision === 'solid' ? 'Solid' : 'Passable'} />
      ))}
      {!hasTransitions ? <Typography sx={{ fontSize: 11, color: '#667383', mt: 0.5 }}>No transitions defined.</Typography> : null}
      <Button onClick={onEdit} sx={{ ...miniActionSx, alignSelf: 'flex-start', mt: 1 }}>Edit states in the tileset</Button>
    </Box>
  )
}

function SummaryRow({ label, icon, value }: { label: string; icon: ReactNode; value: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, minWidth: 0 }}>
      <Typography sx={{ minWidth: 0, fontSize: 12, color: '#d6dee8' }}><IconLabel icon={icon} size={16}>{label}</IconLabel></Typography>
      <Typography noWrap sx={{ fontSize: 12, color: '#8f9baa', flexShrink: 0 }}>{value}</Typography>
    </Box>
  )
}
