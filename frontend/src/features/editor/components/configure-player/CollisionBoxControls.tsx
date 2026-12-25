import { Box, TextField, Typography } from '@mui/material'
import { fieldId } from './playerDraft'
import type { CollisionErrors } from './playerConfigForm'

type CollisionBoxControlsProps = {
  width: string
  height: string
  offsetX: string
  offsetY: string
  errors: CollisionErrors
  onWidthChange: (value: string) => void
  onHeightChange: (value: string) => void
  onOffsetXChange: (value: string) => void
  onOffsetYChange: (value: string) => void
}

const numberFieldSx = {
  '& .MuiOutlinedInput-root': {
    minHeight: 52,
    borderRadius: 1.5,
    bgcolor: 'rgba(255,255,255,0.035)',
    '& fieldset': { borderColor: 'rgba(255,255,255,0.06)' },
    '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.08)' },
    '&.Mui-focused fieldset': { borderColor: 'rgba(93,158,255,0.4)' },
    '&.Mui-error fieldset': { borderColor: 'error.main' },
  },
  '& input[type=number]': {
    MozAppearance: 'textfield',
  },
  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
    WebkitAppearance: 'none',
    margin: 0,
  },
}

function LabeledNumberField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Typography component="label" htmlFor={id} sx={{ fontSize: 13, fontWeight: 500, color: 'rgba(220,230,245,0.72)' }}>
        {label}
      </Typography>
      <TextField
        id={id}
        size="small"
        type="number"
        value={value}
        error={error !== undefined}
        helperText={error}
        onChange={(event) => onChange(event.target.value)}
        sx={numberFieldSx}
      />
    </Box>
  )
}

export function CollisionBoxControls(props: CollisionBoxControlsProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography sx={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(220,230,245,0.42)' }}>
        Collision Box
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        <LabeledNumberField id={fieldId('collisionWidth')} label="Width (px)" value={props.width} error={props.errors.collisionWidth} onChange={props.onWidthChange} />
        <LabeledNumberField id={fieldId('collisionHeight')} label="Height (px)" value={props.height} error={props.errors.collisionHeight} onChange={props.onHeightChange} />
        <LabeledNumberField id={fieldId('collisionOffsetX')} label="Offset X (px)" value={props.offsetX} error={props.errors.collisionOffsetX} onChange={props.onOffsetXChange} />
        <LabeledNumberField id={fieldId('collisionOffsetY')} label="Offset Y (px)" value={props.offsetY} error={props.errors.collisionOffsetY} onChange={props.onOffsetYChange} />
      </Box>
    </Box>
  )
}
