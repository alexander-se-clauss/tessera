import { Box } from '@mui/material'

export function EmptySourceCanvas() {
  return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          placeItems: 'center',
          color: '#667383',
          fontSize: 13,
          border: '1px dashed rgba(255,255,255,0.08)',
          bgcolor: '#080c12',
          backgroundImage: `
            linear-gradient(45deg, #0d1118 25%, transparent 25%),
            linear-gradient(-45deg, #0d1118 25%, transparent 25%),
            linear-gradient(45deg, transparent 75%, #0d1118 75%),
            linear-gradient(-45deg, transparent 75%, #0d1118 75%)
          `,
          backgroundSize: '12px 12px',
          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
        }}
      >
        Choose a PNG to start importing tiles.
      </Box>
  )
}
