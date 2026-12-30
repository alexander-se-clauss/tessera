import { MenuItem, TextField } from '@mui/material'
import type { ResetBehavior } from '../model/types'
import { destructibleResetLabel, RESET_BEHAVIORS } from './resetBehaviors'

type ResetBehaviorFieldProps = {
  value: ResetBehavior
  onChange: (value: ResetBehavior) => void
  /** For something that can be destroyed. */
  destructible?: boolean
}

/** When something that was placed on a map goes back to how it was. The same choice for objects and events. */
export function ResetBehaviorField({ value, onChange, destructible = false }: ResetBehaviorFieldProps) {
  return (
    <TextField select label="Reset behavior" fullWidth value={value} onChange={({ target }) => onChange(target.value as ResetBehavior)}>
      {RESET_BEHAVIORS.map(({ value: option, label }) => <MenuItem key={option} value={option}>{destructible ? destructibleResetLabel(option) : label}</MenuItem>)}
    </TextField>
  )
}
