import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import type { SpriteFrame } from '../../types/sprite'
import { settingGridSx } from '../action/actionStyles'
import { PositionRow } from './PositionRow'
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
        <Box sx={settingGridSx('24px', 68)}>
          <Typography sx={{ fontSize: 13, color: 'rgba(220,230,245,0.68)' }}>Duration</Typography>
          <StepperField
            label="Duration" value={selectedFrame.duration} min={1} max={9999}
            onChange={value => onUpdate({ duration: value })}
          />
          <Typography sx={{ fontSize: 13, color: 'rgba(220,230,245,0.52)' }}>ms</Typography>

          <PositionRow
            caption="Offset" label="Offset" x={selectedFrame.offsetX} y={selectedFrame.offsetY}
            min={-15} max={{ x: 15, y: 15 }}
            onChange={({ x, y }) => onUpdate(x === undefined ? { offsetY: y } : { offsetX: x })}
          />
        </Box>
      ) : (
        <Box sx={{ minHeight: 8 }} />
      )}
    </Box>
  )
}
