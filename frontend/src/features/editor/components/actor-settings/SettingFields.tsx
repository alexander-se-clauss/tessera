import { Box, FormControlLabel, Switch, TextField, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { useDraftText } from '../../hooks/useDraftText'
import { settingGridSx, settingLabelSx } from '../../sprites/components/action/actionStyles'
import { settingFieldSx } from './panelStyles'

/** A setting with its label on the left. Several short values share the row. */
export function SettingRow({ label, columns = '1fr', children }: { label: string; columns?: string; children: ReactNode }) {
  return (
    <Box sx={{ ...settingGridSx(), alignItems: 'start' }}>
      <Typography sx={{ ...settingLabelSx, lineHeight: '36px' }}>{label}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: columns, gap: 1, minWidth: 0 }}>{children}</Box>
    </Box>
  )
}

/** The short name of a value in front of it, such as "X". */
export const ShortLabel = ({ children }: { children: string }) => <Box component="span" sx={{ fontSize: 12, color: 'text.secondary', pr: 1, whiteSpace: 'nowrap' }}>{children}</Box>

type SettingSelectProps = {
  /** Name for screen readers. */
  label: string
  id?: string
  value: string | number
  error?: boolean
  disabled?: boolean
  helperText?: string
  renderValue?: () => ReactNode
  onChange: (value: string) => void
  /** The `MenuItem`s. */
  children: ReactNode
}

export function SettingSelect({ label, id, value, error, disabled, helperText, renderValue, onChange, children }: SettingSelectProps) {
  return (
    <TextField
      select variant="standard" value={value} error={error} disabled={disabled} helperText={helperText}
      onChange={({ target }) => onChange(target.value)}
      slotProps={{ select: { displayEmpty: true, renderValue, SelectDisplayProps: { id, 'aria-label': label, 'aria-labelledby': undefined } } }}
      sx={settingFieldSx}
    >
      {children}
    </TextField>
  )
}

/** An option that is on or off, with its label on the left. */
export function SettingSwitch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <FormControlLabel
      label={label} labelPlacement="start" disabled={disabled}
      control={<Switch size="small" checked={checked} onChange={({ target }) => onChange(target.checked)} />}
      sx={{ m: 0, minHeight: 36, justifyContent: 'space-between', '& .MuiFormControlLabel-label': { fontSize: 14 } }}
    />
  )
}

type RequiredTextFieldProps = {
  label: string
  shortLabel?: string
  value: string
  maxLength: number
  onChange: (value: string) => void
}

/** A text that must not be empty. An empty one is not taken over. */
export function RequiredTextField({ label, shortLabel, value, maxLength, onChange }: RequiredTextFieldProps) {
  const draft = useDraftText(value)
  const isEmpty = draft.text.trim() === ''
  return (
    <TextField
      variant="standard"
      value={draft.text}
      error={isEmpty}
      helperText={isEmpty ? 'Enter a text.' : undefined}
      onChange={({ target }) => {
        const text = target.value.trim()
        draft.setText(target.value, text || null)
        if (text) onChange(text)
      }}
      onBlur={draft.reset}
      slotProps={{ input: { startAdornment: shortLabel && <ShortLabel>{shortLabel}</ShortLabel> }, htmlInput: { maxLength, 'aria-label': label } }}
      sx={settingFieldSx}
    />
  )
}

type NumberFieldProps = {
  label: string
  shortLabel?: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

/** A whole number. An invalid one is not taken over. */
export const WholeNumberField = (props: NumberFieldProps) => <NumberField {...props} pattern={/^-?\d+$/} />

/** A number that can have decimals. An invalid one is not taken over. */
export const DecimalField = (props: NumberFieldProps) => <NumberField {...props} pattern={/^-?\d*\.?\d+$/} step="any" />

function NumberField({ label, shortLabel, value, min, max, pattern, step, onChange }: NumberFieldProps & { pattern: RegExp; step?: 'any' }) {
  const draft = useDraftText(String(value))
  const isValid = (text: string) => pattern.test(text) && Number(text) >= min && Number(text) <= max
  const hasError = !isValid(draft.text)
  return (
    <TextField
      variant="standard"
      type="number"
      value={draft.text}
      error={hasError}
      helperText={hasError ? `${min} to ${max}` : undefined}
      onChange={({ target }) => {
        const number = isValid(target.value) ? Number(target.value) : null
        draft.setText(target.value, number === null ? null : String(number))
        if (number !== null) onChange(number)
      }}
      onBlur={draft.reset}
      slotProps={{ input: { startAdornment: shortLabel && <ShortLabel>{shortLabel}</ShortLabel> }, htmlInput: { min, max, step, 'aria-label': label } }}
      sx={settingFieldSx}
    />
  )
}
