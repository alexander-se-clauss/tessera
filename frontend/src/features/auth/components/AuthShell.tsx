import { Box } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { publicPageSx } from '../../../app/pageStyles'
import { editorTokens as tok } from '../../../app/theme'

type AuthShellProps = {
  children: ReactNode
}

export function AuthShell({ children }: AuthShellProps) {
  const navigate = useNavigate()

  return (
    <Box
      sx={{
        ...publicPageSx,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box sx={{ padding: '20px 24px 6px', display: 'flex' }}>
        <Box
          component="button"
          type="button"
          onClick={() => navigate('/')}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: tok.text.muted,
            fontSize: '13px',
            cursor: 'pointer',
            background: 'transparent',
            border: 'none',
            fontFamily: 'inherit',
            padding: 0,
            '&:focus-visible': { outline: `2px solid ${tok.accent.main}`, outlineOffset: 4 },
            '&:hover': {
              color: tok.text.primary,
            },
          }}
        >
          <ArrowBackIcon sx={{ fontSize: '14px' }} />
          Back
        </Box>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '32px 24px 64px' }}>
        <Box
          sx={{
            background: tok.background.panel,
            border: tok.border.subtle,
            borderRadius: `${tok.radius.panel}px`,
            boxShadow: tok.shadow.panel,
            padding: { xs: '24px', sm: '32px' },
            width: '100%',
            maxWidth: '420px',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  )
}
