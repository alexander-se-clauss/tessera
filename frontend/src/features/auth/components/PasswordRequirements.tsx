import { Box, Typography } from '@mui/material'
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked'
import { editorTokens as tok } from '../../../app/theme'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import type { registrationPasswordChecks } from '../model/registrationPassword'

type PasswordRequirementsProps = {
  checks: ReturnType<typeof registrationPasswordChecks>
}

export function PasswordRequirements({ checks }: PasswordRequirementsProps) {
  return (
    <Box
      sx={{
        padding: '11px 14px',
        background: tok.background.soft,
        borderRadius: '8px',
        border: tok.border.strong,
      }}
    >
      <Typography sx={{ fontSize: '12px', color: tok.text.muted, marginBottom: '8px', letterSpacing: '0.06em' }}>
        PASSWORD REQUIREMENTS
      </Typography>
      {checks.map(check => <RequirementRow key={check.label} {...check} />)}
    </Box>
  )
}

function RequirementRow({ label, met }: { label: string; met: boolean }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: met ? 'success.main' : tok.text.muted, '& + &': { mt: '6px' } }}>
      {met ? <CheckCircleIcon sx={{ fontSize: '12px', color: 'success.main' }} /> : <RadioButtonUncheckedIcon sx={{ fontSize: '12px' }} />}
      <Typography sx={{ fontSize: '12px', color: 'inherit' }}>{label}</Typography>
    </Box>
  )
}
