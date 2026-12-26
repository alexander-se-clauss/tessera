import { Box, Typography } from '@mui/material'

export function EmptySurface({ message }: { message: string }) {
  return (
    <Box sx={{ borderRadius: '2px', border: '1px solid rgba(255,255,255,0.05)', background: 'rgba(255,255,255,0.015)', minHeight: 120, width: '100%', maxWidth: '100%', display: 'grid', placeItems: 'center', px: 3, textAlign: 'center', minWidth: 0 }}>
      <Typography sx={{ fontSize: 13, color: '#8b949e', lineHeight: 1.5 }}>{message}</Typography>
    </Box>
  )
}
