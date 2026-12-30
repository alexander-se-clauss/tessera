import { MenuItem, TextField, Typography } from '@mui/material'
import type { ResetBehavior } from '../model/types'
import { destructibleResetLabel, RESET_BEHAVIORS } from './resetBehaviors'

const INHERIT = 'inherit'

type PlacementResetProps = {
  /** What the object follows without an override. */
  tileDefault: ResetBehavior
  own: ResetBehavior | null | undefined
  /** Undefined follows the tile again. */
  onChange: (own: ResetBehavior | undefined) => void
}

/** When a placed destructible object goes back to how it was. */
export function PlacementReset({ tileDefault, own, onChange }: PlacementResetProps) {
  return (
    <>
      <TextField
        select label="Reset behavior" fullWidth value={own ?? INHERIT}
        onChange={({ target }) => onChange(target.value === INHERIT ? undefined : target.value as ResetBehavior)}
      >
        <MenuItem value={INHERIT}>Use tile default</MenuItem>
        {RESET_BEHAVIORS.map(({ value }) => <MenuItem key={value} value={value}>{destructibleResetLabel(value)}</MenuItem>)}
      </TextField>
      {own == null && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>From the tile: {destructibleResetLabel(tileDefault)}</Typography>}
    </>
  )
}
