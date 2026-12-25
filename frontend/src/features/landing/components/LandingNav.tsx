import { Box } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { primaryActionSx, secondaryActionSx } from '../../../app/pageStyles'
import { ProductLogo } from '../../../app/shell/ProductLogo'
import { editorTokens as tok } from '../../../app/theme'

const navLinkSx = {
  fontSize: '13px',
  color: tok.text.muted,
  padding: '4px 10px',
  textDecoration: 'none',
  '&:focus-visible': { outline: `2px solid ${tok.accent.main}`, outlineOffset: 4 },
  cursor: 'pointer',
  transition: 'color 120ms ease',
  '&:hover': {
    color: tok.text.primary,
  },
}

const navButtonSx = { ...secondaryActionSx, padding: '6px 12px' }

export function LandingNav() {
  const navigate = useNavigate()

  return (
    <Box
      sx={{
        width: '100%',
        minHeight: 56,
        flexWrap: 'wrap',
        padding: '8px 24px',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      <ProductLogo />

      <Box component="a" href="#features" sx={navLinkSx}>Features</Box>

      <Box sx={{ flex: 1 }} />

      <Box sx={{ display: 'flex', gap: '6px' }}>
        <Box component="button" type="button" sx={navButtonSx} onClick={() => navigate('/')}>
          Home
        </Box>
        <Box component="button" type="button" sx={navButtonSx} onClick={() => navigate('/login')}>
          Sign in
        </Box>
        <Box
          component="button"
          type="button"
          onClick={() => navigate('/register')}
          sx={{ ...primaryActionSx, padding: '6px 12px' }}
        >
          Get started
        </Box>
      </Box>
    </Box>
  )
}
