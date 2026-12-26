import { Box, MenuItem, Typography } from '@mui/material'
import { SettingRow, SettingSelect } from './SettingFields'
import { FittedSpriteFrame } from './SpriteFrameCanvas'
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
          renderValue={() => (selectedSprite ? <SpriteName sprite={selectedSprite} /> : sprites.length > 0 ? 'Choose a sprite' : 'No sprites imported yet')}
        >
          {sprites.length === 0 && <MenuItem value="" disabled>No sprites imported yet</MenuItem>}
          {sprites.map((sprite) => <MenuItem key={sprite.id} value={sprite.id}><SpriteName sprite={sprite} /></MenuItem>)}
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

function SpriteName({ sprite }: { sprite: SpriteOption }) {
  return (
    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Box component="span" sx={{ width: 24, height: 24, flexShrink: 0, display: 'grid', placeItems: 'center' }}><FittedSpriteFrame frame={sprite.previewFrame} size={24} /></Box>
      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sprite.name}</Box>
    </Box>
  )
}
