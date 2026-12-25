import { Box } from '@mui/material'
import { linkSx } from '../../../app/pageStyles'
import { editorTokens as tok } from '../../../app/theme'

export function FooterLink({ prefix, action, href }: { prefix: string; action: string; href: string }) {
  return (
    <Box sx={{ marginTop: '20px', textAlign: 'center', fontSize: '13px', color: tok.text.muted }}>
      {prefix}{' '}
      <Box
        component="a"
        href={href}
        sx={linkSx}
      >
        {action}
      </Box>
    </Box>
  )
}
