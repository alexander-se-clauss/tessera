import { FormControl, InputLabel, MenuItem, Select, type SxProps, type Theme } from '@mui/material'
import type { ResetBehavior } from '../model/types'

type ResetBehaviorFieldProps = {
  value: ResetBehavior
  onChange: (value: ResetBehavior) => void
  sx?: SxProps<Theme>
}

/** When something that was placed on a map goes back to how it was. The same choice for objects and events. */
export function ResetBehaviorField({ value, onChange, sx }: ResetBehaviorFieldProps) {
  return (
    <FormControl size="small" fullWidth sx={sx}>
      <InputLabel>Reset behavior</InputLabel>
      <Select label="Reset behavior" value={value} onChange={({ target }) => onChange(target.value as ResetBehavior)}>
        <MenuItem value="never">Never</MenuItem>
        <MenuItem value="on_room_exit">On leaving the map</MenuItem>
        <MenuItem value="on_group_exit">On leaving the map group</MenuItem>
        <MenuItem value="on_respawn">On respawn</MenuItem>
      </Select>
    </FormControl>
  )
}
