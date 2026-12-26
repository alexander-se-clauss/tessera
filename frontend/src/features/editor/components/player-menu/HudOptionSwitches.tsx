import { Box, FormControlLabel, Switch } from '@mui/material'
import type { HudOptions } from '../../model/hudSettings'

const OPTIONS: ReadonlyArray<{ name: keyof HudOptions; label: string }> = [
  { name: 'showHealth', label: 'Health' },
  { name: 'showRupees', label: 'Rupees' },
  { name: 'showKeys', label: 'Keys' },
  { name: 'alwaysShowSmallKeys', label: 'Zero small keys outside of dungeons' },
  { name: 'padCounters', label: 'Leading zeros, like 0042' },
]

type HudOptionSwitchesProps = {
  options: HudOptions
  onChange: (name: keyof HudOptions, value: boolean) => void
}

export function HudOptionSwitches({ options, onChange }: HudOptionSwitchesProps) {
  return (
    <Box sx={{ display: 'grid', gridAutoFlow: { sm: 'column' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gridTemplateRows: { sm: 'repeat(3, auto)' }, columnGap: 4, rowGap: 0.5 }}>
      {OPTIONS.map(({ name, label }) => (
        <FormControlLabel
          key={name}
          label={label}
          labelPlacement="start"
          // Without keys, it has no effect.
          disabled={name === 'alwaysShowSmallKeys' && !options.showKeys}
          control={<Switch size="small" checked={options[name]} onChange={({ target }) => onChange(name, target.checked)} />}
          sx={{ m: 0, minHeight: 32, justifyContent: 'space-between', gap: 2, '& .MuiFormControlLabel-label': { fontSize: 14, color: 'rgba(240,245,255,0.92)' } }}
        />
      ))}
    </Box>
  )
}
