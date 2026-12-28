import { Box, FormControlLabel, Switch } from '@mui/material'
import type { HudIconName, HudOptions } from '../../model/hudSettings'
import { HudIcon } from '../HudIcon'
import { IconLabel } from '../IconLabel'

const OPTIONS: ReadonlyArray<{ name: keyof HudOptions; label: string; icon?: HudIconName }> = [
  { name: 'showHealth', label: 'Health', icon: 'fullHeart' },
  { name: 'showRupees', label: 'Rupees', icon: 'rupee' },
  { name: 'showKeys', label: 'Keys', icon: 'smallKey' },
  { name: 'alwaysShowSmallKeys', label: 'Zero small keys outside of dungeons', icon: 'smallKey' },
  { name: 'padCounters', label: 'Leading zeros, like 0042' },
]

type HudOptionSwitchesProps = {
  options: HudOptions
  onChange: (name: keyof HudOptions, value: boolean) => void
}

export function HudOptionSwitches({ options, onChange }: HudOptionSwitchesProps) {
  return (
    <Box sx={{ display: 'grid', gridAutoFlow: { sm: 'column' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gridTemplateRows: { sm: 'repeat(3, auto)' }, columnGap: 4, rowGap: 0.5 }}>
      {OPTIONS.map(({ name, label, icon }) => (
        <FormControlLabel
          key={name}
          label={<IconLabel icon={icon && <HudIcon name={icon} size={16} />} size={16}>{label}</IconLabel>}
          labelPlacement="start"
          // Without keys, it has no effect.
          disabled={name === 'alwaysShowSmallKeys' && !options.showKeys}
          control={<Switch checked={options[name]} onChange={({ target }) => onChange(name, target.checked)} />}
        />
      ))}
    </Box>
  )
}
