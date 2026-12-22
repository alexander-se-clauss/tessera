import { Box } from '@mui/material'
import { authTokens as auth } from '../../../app/theme'

export function FooterLink({ prefix, action, onClick }: { prefix: string; action: string; onClick: () => void }) {
  return (
    <Box sx={{ marginTop: '20px', textAlign: 'center', fontSize: '11px', color: auth.text.muted }}>
      {prefix}{' '}
      <Box component="span" onClick={onClick} sx={{ color: auth.accent, cursor: 'pointer' }}>
        {action}
      </Box>
    </Box>
  )
}
