import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import { Box, MenuItem, Select, Typography } from '@mui/material'
import { fieldId } from './playerDraft'
import { FittedSpriteFrame } from './SpriteFrameCanvas'
import type { SpriteOption } from './types'

type SpriteSelectControlProps = {
  sprites: SpriteOption[]
  value: number | ''
  onChange: (value: number | '') => void
}

export function SpriteSelectControl({ sprites, value, onChange }: SpriteSelectControlProps) {
  const selectedSprite = sprites.find((sprite) => sprite.id === value) ?? null
  const isMissing = value !== '' && !selectedSprite
  const placeholder = sprites.length > 0 ? 'Choose a sprite' : 'No sprites imported yet'

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        <Typography id="player-sprite-label" sx={{ fontSize: 13, fontWeight: 500, color: 'rgba(220,230,245,0.72)' }}>
          Player sprite
        </Typography>
        <Select
          value={selectedSprite ? value : ''}
          error={isMissing}
          onChange={(event) => onChange(event.target.value ? Number(event.target.value) : '')}
          displayEmpty
          labelId="player-sprite-label"
          SelectDisplayProps={{ id: fieldId('spriteId') }}
          IconComponent={KeyboardArrowDownRoundedIcon}
          renderValue={() => (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: 1.5,
                  overflow: 'hidden',
                  bgcolor: 'rgba(255,255,255,0.03)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <FittedSpriteFrame frame={selectedSprite?.previewFrame ?? null} size={32} />
              </Box>
              <Typography sx={{ fontSize: 15, fontWeight: 500, color: 'rgba(240,245,255,0.94)' }}>
                {selectedSprite?.name ?? placeholder}
              </Typography>
            </Box>
          )}
          sx={{
            minHeight: 56,
            borderRadius: 1.5,
            bgcolor: 'rgba(255,255,255,0.03)',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.06)' },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.09)' },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(93,158,255,0.45)' },
          }}
        >
          {sprites.length === 0 ? (
            <MenuItem value="" disabled>No sprites imported yet</MenuItem>
          ) : (
            sprites.map((sprite) => (
              <MenuItem key={sprite.id} value={sprite.id} sx={{ minHeight: 52 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Box
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: 1,
                      overflow: 'hidden',
                      bgcolor: 'rgba(255,255,255,0.03)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <FittedSpriteFrame frame={sprite.previewFrame} size={28} />
                  </Box>
                  <Typography sx={{ fontSize: 14 }}>{sprite.name}</Typography>
                </Box>
              </MenuItem>
            ))
          )}
        </Select>
        {isMissing && (
          <Typography role="alert" sx={{ fontSize: 12, color: 'error.main' }}>
            The configured sprite no longer exists. {sprites.length > 0 ? 'Choose another one.' : 'Import a new one first.'}
          </Typography>
        )}
      </Box>
    </Box>
  )
}
