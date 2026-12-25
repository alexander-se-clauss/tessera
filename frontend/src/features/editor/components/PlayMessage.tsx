import { Box } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { editorTokens as tok } from '../../../app/theme'

/** Says why the preview did not start. Stays in the page without a text, so that screen readers notice a new one. */
export function PlayMessage({ text, sx }: { text: string | null; sx: SxProps<Theme> }) {
  return (
    <Box role="status" sx={[{ position: 'absolute', zIndex: 5, pointerEvents: 'none' }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {text ? (
        <Box
          sx={{
            width: 'max-content',
            maxWidth: 280,
            px: 1.5,
            py: 1,
            borderRadius: `${tok.control.radius}px`,
            border: `1px solid ${tok.border.colorMid}`,
            background: tok.surface.panel,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
            fontSize: 13,
            lineHeight: 1.4,
            color: 'text.primary',
          }}
        >
          {text}
        </Box>
      ) : null}
    </Box>
  )
}
