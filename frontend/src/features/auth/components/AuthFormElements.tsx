import { Box } from '@mui/material'
import { authTokens as auth } from '../../../app/theme'

export function FooterLink({ prefix, action, href }: { prefix: string; action: string; href: string }) {
  return (
    <Box sx={{ marginTop: '20px', textAlign: 'center', fontSize: '11px', color: auth.text.muted }}>
      {prefix}{' '}
      <Box
        component="a"
        href={href}
        sx={{
          color: auth.accent,
          textDecoration: 'none',
          '&:hover': { textDecoration: 'underline' },
          '&:focus-visible': { outline: `2px solid ${auth.accent}`, outlineOffset: 4 },
        }}
      >
        {action}
      </Box>
    </Box>
  )
}
