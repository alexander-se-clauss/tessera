import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import type { SpriteFrame } from '../../types/sprite'
import { StepperField } from './StepperField'

type Props = {
  selectedFrame: SpriteFrame | null
  onRemove: () => void
  onUpdate: (updates: Partial<SpriteFrame>) => void
}

export function FrameSettings({ selectedFrame, onRemove, onUpdate }: Props) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.35 }}>
          Frame settings
        </Typography>
        {selectedFrame && (
          <Tooltip title="Delete frame">
            <IconButton
              size="small"
              onClick={onRemove}
              sx={{ color: '#6a737d', '&:hover': { color: '#e84b4a', background: 'rgba(255,255,255,0.04)' } }}
            >
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      {selectedFrame ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: '68px minmax(0, 1fr) 24px', columnGap: 1, rowGap: 1, alignItems: 'center' }}>
          <Typography sx={{ fontSize: 13, color: 'rgba(220,230,245,0.68)' }}>Duration</Typography>
          <StepperField
            label="Duration" value={selectedFrame.duration} min={1} max={9999}
            onChange={value => onUpdate({ duration: value })}
          />
          <Typography sx={{ fontSize: 13, color: 'rgba(220,230,245,0.52)' }}>ms</Typography>

          <Typography sx={{ fontSize: 13, color: 'rgba(220,230,245,0.68)' }}>Offset</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1.25, alignItems: 'end' }}>
            <StepperField
              label="Offset X" value={selectedFrame.offsetX} min={-15} max={15}
              onChange={value => onUpdate({ offsetX: value })}
            />
            <StepperField
              label="Offset Y" value={selectedFrame.offsetY} min={-15} max={15}
              onChange={value => onUpdate({ offsetY: value })}
            />
          </Box>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>px</Typography>
        </Box>
      ) : (
        <Box sx={{ minHeight: 8 }} />
      )}
    </Box>
  )
}
