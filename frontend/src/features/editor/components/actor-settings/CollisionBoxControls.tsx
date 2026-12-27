import { TextField } from '@mui/material'
import type { CollisionErrors, CollisionField, CollisionForm } from './actorForm'
import { settingFieldSx } from './panelStyles'
import { ShortLabel, SettingRow } from './SettingFields'

type CollisionBoxControlsProps = {
  form: CollisionForm
  errors: CollisionErrors
  onChange: (changes: Partial<CollisionForm>) => void
  /** Starts the names of the fields if a dialog has several boxes. */
  name?: string
  /** The ID of a field, which gets the focus if it has to be corrected. */
  fieldId: (field: CollisionField) => string
}

export function CollisionBoxControls({ form, errors, onChange, name, fieldId }: CollisionBoxControlsProps) {
  const renderField = (field: CollisionField, label: string, shortLabel: string) => (
    <TextField
      id={fieldId(field)} variant="standard" type="number" value={form[field]}
      error={errors[field] !== undefined} helperText={errors[field]}
      onChange={({ target }) => onChange({ [field]: target.value })}
      slotProps={{ input: { startAdornment: <ShortLabel>{shortLabel}</ShortLabel> }, htmlInput: { 'aria-label': name ? `${name}: ${label}` : label } }}
      sx={settingFieldSx}
    />
  )
  return (
    <>
      <SettingRow label="Size" columns="1fr 1fr">
        {renderField('collisionWidth', 'Width (px)', 'W')}
        {renderField('collisionHeight', 'Height (px)', 'H')}
      </SettingRow>
      <SettingRow label="Offset" columns="1fr 1fr">
        {renderField('collisionOffsetX', 'Offset X (px)', 'X')}
        {renderField('collisionOffsetY', 'Offset Y (px)', 'Y')}
      </SettingRow>
    </>
  )
}
