import { Box, Switch, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'

type SendsTriggerSectionProps = {
  /** Null if nothing is sent. */
  triggerId: string | null
  /** Whether something else on the map sends the ID, although it should not be shared. */
  isTaken: boolean
  maxLength?: number
  onSwitch: (isOn: boolean) => void
  onChangeId: (triggerId: string) => void
  /** Below the ID: when it is sent. */
  children: ReactNode
}

/** The section "Sends trigger" of placed objects and enemies. */
export function SendsTriggerSection({ triggerId, isTaken, maxLength, onSwitch, onChangeId, children }: SendsTriggerSectionProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 }}>
        <Typography sx={sectionLabelSx}>Sends trigger</Typography>
        <Switch size="small" checked={triggerId !== null} onChange={(event) => onSwitch(event.target.checked)} slotProps={{ input: { 'aria-label': 'Sends trigger' } }} />
      </Box>
      {triggerId !== null ? (
        <>
          <TextField
            size="small"
            label="Trigger ID"
            sx={{ ...ctrlSx, ...(isTaken ? { '& .MuiOutlinedInput-notchedOutline': { borderColor: '#f44336 !important' } } : {}) }}
            value={triggerId}
            helperText={isTaken ? 'Trigger ID already in use on this map' : undefined}
            slotProps={{ formHelperText: { sx: { color: '#f44336', mt: 0.25, mx: 0 } }, htmlInput: { maxLength } }}
            onChange={(event) => onChangeId(event.target.value)}
          />
          {children}
        </>
      ) : null}
    </Box>
  )
}
