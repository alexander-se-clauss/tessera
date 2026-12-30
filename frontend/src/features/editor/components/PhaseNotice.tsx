import { Box, Button, Typography } from '@mui/material'
import type { BlockedEditNotice } from '../hooks/usePhaseMap'
import { editorTokens as tok } from '../../../app/theme'
import { miniActionSx } from './miniActionSx'

/** Says at the top of the canvas why an edit was not done. Stays in the page without a text, so that screen readers notice a new one. */
export function PhaseNotice({ notice }: { notice: BlockedEditNotice | null }) {
  return (
    <Box role="status" sx={{ position: 'absolute', zIndex: 4, top: 16, left: '50%', transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'min(440px, calc(100% - 32px))' }}>
      {notice && (
        <Box
          sx={{
            display: 'flex', flexDirection: 'column', gap: 1.25, px: 1.75, py: 1.5, borderRadius: `${tok.control.radius}px`,
            border: `1px solid ${tok.border.colorMid}`, background: tok.surface.panel, boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          <Typography sx={{ fontSize: 13, lineHeight: 1.5, overflowWrap: 'anywhere' }}>{notice.text}</Typography>
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
            <Button onClick={notice.onClose} sx={miniActionSx}>{notice.onConfirm ? 'Keep' : 'Close'}</Button>
            {notice.onConfirm && <Button onClick={notice.onConfirm} sx={{ ...miniActionSx, color: 'error.main' }}>Remove anyway</Button>}
          </Box>
        </Box>
      )}
    </Box>
  )
}
