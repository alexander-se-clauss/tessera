import { Box } from '@mui/material'
import type { ReactNode } from 'react'
import { EditorToolbar } from '../../../components/EditorToolbar'

export function EmptySourceCanvas({ toolbarContent }: { toolbarContent?: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: '100%', minHeight: 0, flex: 1 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', alignItems: 'center', width: '100%', flexShrink: 0, columnGap: 1.5 }}>
        <EditorToolbar sx={{ width: '100%', justifyContent: 'flex-start', minHeight: 40, py: 0 }}>
          {toolbarContent}
        </EditorToolbar>
      </Box>
      <Box
        sx={{
          flex: 1,
          minHeight: 360,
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
    </Box>
  )
}
