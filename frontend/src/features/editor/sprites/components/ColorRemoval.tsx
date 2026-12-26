import { Box, ButtonBase, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { sectionLabelSx } from './action/actionStyles'

type Props = {
  blockedColors: string[]
  onRemoveBlockedColor: (color: string) => void
}

export function ColorRemoval({ blockedColors, onRemoveBlockedColor }: Props) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0, minHeight: 32 }}>
      <Typography sx={{ ...sectionLabelSx, flexShrink: 0 }}>Color removal</Typography>
      {blockedColors.length === 0 ? (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>No colors removed.</Typography>
      ) : (
        <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', minWidth: 0 }}>
          {blockedColors.map(color => (
            <Tooltip key={color} title={`Unblock ${color}`}>
              <ButtonBase
                onClick={() => onRemoveBlockedColor(color)}
                sx={{
                  gap: 1, height: 32, px: 1, flexShrink: 0, borderRadius: '10px', bgcolor: 'rgba(255,255,255,0.035)',
                  '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(93,158,255,0.14)' },
                }}
              >
                <Box sx={{ width: 16, height: 16, bgcolor: color, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.18)' }} />
                <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>{color}</Typography>
                <CloseIcon sx={{ fontSize: 14 }} />
              </ButtonBase>
            </Tooltip>
          ))}
        </Box>
      )}
    </Box>
  )
}
