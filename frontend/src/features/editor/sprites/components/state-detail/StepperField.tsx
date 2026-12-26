import { inspectorFieldSx } from '../../../components/assetDialogStyles'
import { Box, IconButton, TextField } from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import { useNumberField } from '../../hooks/useNumberField'

const fieldSx = {
  ...inspectorFieldSx,
  width: '100%',
  '& .MuiInputBase-input': { ...inspectorFieldSx['& .MuiInputBase-input'], textAlign: 'right' },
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
          input: { startAdornment: axis && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{axis}</Box> },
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
