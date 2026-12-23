import { Box, Button, Typography } from '@mui/material'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../../features/editor/components/dialogButtonStyles'

type SessionRestoreErrorProps = {
  onRetry: () => void
  onSignIn: () => void
}

/** Shown instead of the page when the stored session could not be checked, for example because the server is down. */
export function SessionRestoreError({ onRetry, onSignIn }: SessionRestoreErrorProps) {
  return (
    <Box
      role="alert"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        p: '24px',
        textAlign: 'center',
        background: `
          radial-gradient(circle at 50% 20%, rgba(67,96,140,0.16), transparent 34%),
          radial-gradient(circle at 80% 10%, rgba(60,120,220,0.08), transparent 28%),
          linear-gradient(180deg, #151b23 0%, #10161d 45%, #0c1117 100%)
        `,
      }}
    >
      <Typography component="h1" sx={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1, color: 'rgba(240,245,255,0.92)' }}>
        Could not restore your session
      </Typography>
      <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: 'rgba(220,230,245,0.72)' }}>
        The server did not answer as expected. Try again, or sign in with your username and password.
      </Typography>
      <Box sx={{ display: 'flex', gap: '8px', mt: '12px' }}>
        <Button onClick={onSignIn} sx={dialogCancelButtonSx}>Sign in</Button>
        <Button variant="contained" onClick={onRetry} sx={dialogPrimaryButtonSx}>Try again</Button>
      </Box>
    </Box>
  )
}
