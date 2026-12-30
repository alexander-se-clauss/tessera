import { MenuItem, TextField } from '@mui/material'
import type { ResetBehavior } from '../model/types'
import { RESET_BEHAVIORS } from './resetBehaviors'

type ResetBehaviorFieldProps = {
  value: ResetBehavior
  onChange: (value: ResetBehavior) => void
  /** What "Never" means here, if that is not clear. */
  neverLabel?: string
}

/** When something that was placed on a map goes back to how it was. The same choice for objects and events. */
export function ResetBehaviorField({ value, onChange, neverLabel }: ResetBehaviorFieldProps) {
  return (
    <TextField select label="Reset behavior" fullWidth value={value} onChange={({ target }) => onChange(target.value as ResetBehavior)}>
      {RESET_BEHAVIORS.map(({ value: option, label }) => <MenuItem key={option} value={option}>{option === 'never' && neverLabel ? neverLabel : label}</MenuItem>)}
    </TextField>
  )
}
