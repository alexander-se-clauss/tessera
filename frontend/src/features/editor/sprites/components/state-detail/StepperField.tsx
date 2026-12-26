import { Box, IconButton, TextField } from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import { useNumberField } from '../../hooks/useNumberField'

const fieldSx = {
  width: '100%',
  '& .MuiInputBase-root': {
    height: 36,
    background: 'rgba(255,255,255,0.035)',
    borderRadius: '10px',
    px: 0.5,
    '&.Mui-focused': { boxShadow: 'inset 0 0 0 1px #5d9eff' },
    color: 'rgba(240,245,255,0.9)',
    fontSize: 14,
    fontWeight: 500,
  },
  '& .MuiInputBase-input': {
    textAlign: 'right' as const,
    py: 0.5,
  },
}

const stepperButtonSx = {
  p: 0,
  minWidth: 0,
  width: 16,
  height: 16,
  color: 'rgba(220,230,245,0.48)',
  '&:hover': {
    color: '#e6edf3',
    background: 'transparent',
  },
}

type Props = {
  /** Name for screen readers, if no label belongs to the field. */
  label?: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

export function StepperField({ label, value, min, max, onChange }: Props) {
  const axis = label?.match(/ ([XY])$/)?.[1]
  const { inputProps, step } = useNumberField({ value, min, max, onChange })
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 16px', alignItems: 'end', columnGap: 0.5 }}>
      <TextField
        variant="standard"
        size="small"
        type="number"
        {...inputProps}
        slotProps={{
          input: { disableUnderline: true, startAdornment: axis && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{axis}</Box> },
          htmlInput: { min, max, 'aria-label': label },
        }}
        sx={fieldSx}
      />
      <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', mb: '1px' }}>
        <IconButton
          size="small"
          aria-label={`Increase ${label ?? 'value'}`}
          onClick={() => step(1)}
          sx={stepperButtonSx}
        >
          <KeyboardArrowUpIcon sx={{ fontSize: 14 }} />
        </IconButton>
        <IconButton
          size="small"
          aria-label={`Decrease ${label ?? 'value'}`}
          onClick={() => step(-1)}
          sx={stepperButtonSx}
        >
          <KeyboardArrowDownIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Box>
    </Box>
  )
}
