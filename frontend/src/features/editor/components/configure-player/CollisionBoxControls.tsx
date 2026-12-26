import { TextField } from '@mui/material'
import type { CollisionErrors, PlayerConfigForm } from './playerConfigForm'
import { settingFieldSx } from './panelStyles'
import { fieldId } from './playerDraft'
import { ShortLabel, SettingRow } from './SettingFields'

type CollisionBoxControlsProps = {
  form: PlayerConfigForm
  errors: CollisionErrors
  onChange: (changes: Partial<PlayerConfigForm>) => void
}

export function CollisionBoxControls({ form, errors, onChange }: CollisionBoxControlsProps) {
  const renderField = (field: keyof CollisionErrors, label: string, shortLabel: string) => (
    <TextField
      id={fieldId(field)} variant="standard" type="number" value={form[field]}
      error={errors[field] !== undefined} helperText={errors[field]}
      onChange={({ target }) => onChange({ [field]: target.value })}
      slotProps={{ input: { startAdornment: <ShortLabel>{shortLabel}</ShortLabel> }, htmlInput: { 'aria-label': label } }}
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
