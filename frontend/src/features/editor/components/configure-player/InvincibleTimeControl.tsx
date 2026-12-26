import { Box, Slider, Typography } from '@mui/material'
import { SettingRow } from '../actor-settings/SettingFields'
import { invincibleDurationLimits, invincibleDurationText } from './playerConfigForm'

/** How long the player cannot be hurt again. */
export function InvincibleTimeControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <SettingRow label="Invincible" columns="minmax(0, 1fr) 72px">
      <Box sx={{ px: 1 }}>
        <Box sx={{ height: 36, display: 'flex', alignItems: 'center' }}>
          <Slider
            aria-label="Invincible time (s)" size="small"
            min={invincibleDurationLimits.min} max={invincibleDurationLimits.max} step={0.1}
            value={value} onChange={(_event, nextValue) => onChange(Number(nextValue))}
            sx={{ color: '#5d9eff' }}
          />
        </Box>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: -0.5 }}>After every damage</Typography>
      </Box>
      <Box sx={{ fontSize: 13, lineHeight: '36px', textAlign: 'right' }}>{invincibleDurationText(value)}</Box>
    </SettingRow>
  )
}
