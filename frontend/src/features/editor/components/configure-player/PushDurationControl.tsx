import { Box, Slider, Typography } from '@mui/material'
import { pushDurationLimits, pushDurationText } from './playerConfigForm'
import { SettingRow } from '../actor-settings/SettingFields'

/** The setting is in the player configuration, but it is the same for every block of the project. */
export function PushDurationControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <SettingRow label="Push time" columns="minmax(0, 1fr) 72px">
      <Box sx={{ px: 1 }}>
        <Box sx={{ height: 36, display: 'flex', alignItems: 'center' }}>
          <Slider
            aria-label="Push duration (s / tile)" size="small"
            min={pushDurationLimits.min} max={pushDurationLimits.max} step={0.05}
            value={value} onChange={(_event, nextValue) => onChange(Number(nextValue))}
            sx={{ color: '#5d9eff' }}
          />
        </Box>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: -0.5 }}>For all pushable objects</Typography>
      </Box>
      <Box sx={{ fontSize: 13, lineHeight: '36px', textAlign: 'right' }}>{pushDurationText(value)}</Box>
    </SettingRow>
  )
}
