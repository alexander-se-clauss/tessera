import { Box, Typography } from '@mui/material'
import { settingGridSx, settingLabelSx } from '../action/actionStyles'
import { StepperField } from './StepperField'

/** How long the selected frame or step is shown. */
export function DurationRow({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (duration: number) => void }) {
  return (
    <Box sx={settingGridSx('24px')}>
      <Typography sx={settingLabelSx}>Duration</Typography>
      <StepperField label={label} value={value} min={1} max={max} onChange={onChange} />
      <Typography sx={settingLabelSx}>ms</Typography>
    </Box>
  )
}
