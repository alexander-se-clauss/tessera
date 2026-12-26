import { Box, Tooltip, Typography } from '@mui/material'
import { StepperField } from './StepperField'
import { settingGridSx, settingLabelSx } from '../action/actionStyles'

type Position = { x: number; y?: never } | { x?: never; y: number }

/** One row with X and Y in pixels. */
export function PositionRow({ caption, hint, label, x, y, min, max, onChange }: {
  caption: string
  hint?: string
  label: string
  x: number
  y: number
  min: number | { x: number; y: number }
  max: { x: number; y: number }
  onChange: (position: Position) => void
}) {
  return (
    <Box sx={{ ...settingGridSx('24px'), gridColumn: '1 / -1' }}>
      <Tooltip title={hint ?? ''} placement="left"><Typography sx={settingLabelSx}>{caption}</Typography></Tooltip>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1.25, alignItems: 'end' }}>
        <StepperField label={`${label} X`} value={x} min={typeof min === 'number' ? min : min.x} max={max.x} onChange={(value) => onChange({ x: value })} />
        <StepperField label={`${label} Y`} value={y} min={typeof min === 'number' ? min : min.y} max={max.y} onChange={(value) => onChange({ y: value })} />
      </Box>
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>px</Typography>
    </Box>
  )
}
