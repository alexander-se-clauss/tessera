import { Box, Slider, Typography } from '@mui/material'
import { speedLimits, speedText } from './actorForm'
import { SettingRow } from './SettingFields'

function describeSpeed(speed: number) {
  if (speed < 2.5) return 'Slow'
  if (speed > 6) return 'Fast'
  return 'Normal'
}

export function MovementSpeedControl({ name = 'Move speed (tiles / s)', value, onChange }: { name?: string; value: number; onChange: (value: number) => void }) {
  return (
    <SettingRow label="Speed" columns="minmax(0, 1fr) 72px">
      <Box sx={{ px: 1 }}>
        <Box sx={{ height: 36, display: 'flex', alignItems: 'center' }}>
          <Slider
            aria-label={name} size="small"
            min={speedLimits.min} max={speedLimits.max} step={0.1}
            value={value} onChange={(_event, nextValue) => onChange(Number(nextValue))}
            sx={{ color: '#5d9eff' }}
          />
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: -0.5 }}>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Slow</Typography>
          <Typography sx={{ fontSize: 12 }}>{describeSpeed(value)}</Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Fast</Typography>
        </Box>
      </Box>
      <Box sx={{ fontSize: 13, lineHeight: '36px', textAlign: 'right' }}>{speedText(value)}</Box>
    </SettingRow>
  )
}
