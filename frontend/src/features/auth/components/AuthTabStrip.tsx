import { Box } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { secondaryActionSx } from '../../../app/pageStyles'
import { editorTokens as tok } from '../../../app/theme'

type AuthTabStripProps = {
  active: 'login' | 'register'
}

export function AuthTabStrip({ active }: AuthTabStripProps) {
  const navigate = useNavigate()

  return (
    <Box sx={{ display: 'flex', gap: '8px', marginBottom: '22px' }}>
      <TabButton active={active === 'login'} label="Sign in" onClick={() => navigate('/login')} />
      <TabButton active={active === 'register'} label="Register" onClick={() => navigate('/register')} />
    </Box>
  )
}

function TabButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      sx={{
        ...secondaryActionSx,
        flex: 1,
        ...(active ? { background: tok.accent.soft, border: `1px solid ${tok.accent.border}`, '&:hover': {} } : { color: tok.text.muted }),
      }}
    >
      {label}
    </Box>
  )
}
