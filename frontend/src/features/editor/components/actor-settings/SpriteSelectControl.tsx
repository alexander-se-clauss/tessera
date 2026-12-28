import { Box, MenuItem, Typography } from '@mui/material'
import { SettingRow, SettingSelect } from './SettingFields'
import { SpriteLabel } from './SpriteLabel'
import type { SpriteOption } from './types'

type SpriteSelectControlProps = {
  /** Name for screen readers. */
  label: string
  id: string
  sprites: SpriteOption[]
  value: number | ''
  onChange: (value: number | '') => void
}

export function SpriteSelectControl({ label, id, sprites, value, onChange }: SpriteSelectControlProps) {
  const selectedSprite = sprites.find((sprite) => sprite.id === value) ?? null
  const isMissing = value !== '' && !selectedSprite
  return (
    <Box sx={{ flexShrink: 0 }}>
      <SettingRow label="Sprite">
        <SettingSelect
          label={label} id={id} value={selectedSprite ? value : ''} error={isMissing}
          onChange={(spriteId) => onChange(spriteId ? Number(spriteId) : '')}
          renderValue={() => (selectedSprite ? <SpriteLabel name={selectedSprite.name} frame={selectedSprite.previewFrame} /> : sprites.length > 0 ? 'Choose a sprite' : 'No sprites imported yet')}
        >
          {sprites.length === 0 && <MenuItem value="" disabled>No sprites imported yet</MenuItem>}
          {sprites.map((sprite) => <MenuItem key={sprite.id} value={sprite.id}><SpriteLabel name={sprite.name} frame={sprite.previewFrame} /></MenuItem>)}
        </SettingSelect>
      </SettingRow>
      {isMissing && (
        <Typography role="alert" sx={{ fontSize: 12, color: 'error.main', mt: 0.5 }}>
          The configured sprite no longer exists. {sprites.length > 0 ? 'Choose another one.' : 'Import a new one first.'}
        </Typography>
      )}
    </Box>
  )
}
