import { Box, Tooltip, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'

type Props = {
  blockedColors: string[]
  onRemoveBlockedColor: (color: string) => void
}

export function ColorRemoval({ blockedColors, onRemoveBlockedColor }: Props) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mt: 0.75 }}>
      <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.35 }}>
        Color removal
      </Typography>
      {blockedColors.length === 0 ? (
        <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.42)', lineHeight: 1.45 }}>
          No colors removed.
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          {blockedColors.map((color) => (
            <Tooltip key={color} title={`Unblock ${color}`}>
              <Box
                onClick={() => onRemoveBlockedColor(color)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  height: 32,
                  px: 0.875,
                  borderRadius: '4px',
                  bgcolor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'rgba(255,255,255,0.1)' },
                }}
              >
                <Box sx={{ width: 20, height: 20, bgcolor: color, borderRadius: '6px', border: '1px solid rgba(255,255,255,0.18)', flexShrink: 0 }} />
                <Typography sx={{ fontSize: 13, color: '#8b949e', lineHeight: 1.35 }}>
                  {color}
                </Typography>
                <CloseIcon sx={{ fontSize: 12, color: '#6a737d' }} />
              </Box>
            </Tooltip>
          ))}
        </Box>
      )}
    </Box>
  )
}
