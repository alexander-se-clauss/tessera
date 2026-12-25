import { TextField } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { useDraftText } from '../../hooks/useDraftText'

type NameFieldProps = {
  label: string
  value: string
  maxLength: number
  helperText?: string
  onChange: (value: string) => void
}

/** A text that must not be empty. An empty one is not taken over. */
export function RequiredTextField({ label, value, maxLength, helperText, onChange }: NameFieldProps) {
  const draft = useDraftText(value)
  const isEmpty = draft.text.trim() === ''
  return (
    <TextField
      size="small"
      label={label}
      value={draft.text}
      error={isEmpty}
      helperText={isEmpty ? 'Enter a text.' : helperText}
      onChange={({ target }) => {
        const text = target.value.trim()
        draft.setText(target.value, text || null)
        if (text) onChange(text)
      }}
      onBlur={draft.reset}
      slotProps={{ htmlInput: { maxLength } }}
    />
  )
}

type WholeNumberFieldProps = {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  sx?: SxProps<Theme>
}

/** A whole number. An invalid one is not taken over. */
export function WholeNumberField({ label, value, min, max, onChange, sx }: WholeNumberFieldProps) {
  const draft = useDraftText(String(value))
  const isValid = (text: string) => /^-?\d+$/.test(text) && Number(text) >= min && Number(text) <= max
  const hasError = !isValid(draft.text)
  return (
    <TextField
      size="small"
      type="number"
      label={label}
      value={draft.text}
      error={hasError}
      helperText={hasError ? `${min} to ${max}` : undefined}
      onChange={({ target }) => {
        const number = isValid(target.value) ? Number(target.value) : null
        draft.setText(target.value, number === null ? null : String(number))
        if (number !== null) onChange(number)
      }}
      onBlur={draft.reset}
      slotProps={{ htmlInput: { min, max } }}
      sx={sx}
    />
  )
}
