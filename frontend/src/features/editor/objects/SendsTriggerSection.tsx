import { PlacementHelp } from '../components/PlacementHelp'
import { Box, Switch, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { sectionLabelSx } from './objectInspectorStyles'

type SendsTriggerSectionProps = {
  /** Null if nothing is sent. */
  triggerId: string | null
  /** Whether something else on the map sends the ID, although it should not be shared. */
  isTaken: boolean
  maxLength?: number
  onSwitch: (isOn: boolean) => void
  onChangeId: (triggerId: string) => void
  /** Below the ID: when it is sent. */
  help?: string
  children?: ReactNode
}

/** The section "Sends trigger" of placed objects and enemies. */
export function SendsTriggerSection({ triggerId, isTaken, maxLength, onSwitch, onChangeId, help, children }: SendsTriggerSectionProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
        <Typography sx={sectionLabelSx}>Sends trigger</Typography>
        <Switch checked={triggerId !== null} onChange={(event) => onSwitch(event.target.checked)} slotProps={{ input: { 'aria-label': 'Sends trigger' } }} />
      </Box>
      {triggerId !== null ? (
        <>
          <PlacementHelp label="sending triggers" detail={help}>
            <TextField fullWidth
              label="Trigger ID"
              error={isTaken}
              value={triggerId}
              helperText={isTaken ? 'Trigger ID already in use on this map' : undefined}
              slotProps={{ htmlInput: { maxLength } }}
              onChange={(event) => onChangeId(event.target.value)}
            />
          </PlacementHelp>
          {children}
        </>
      ) : null}
    </Box>
  )
}
