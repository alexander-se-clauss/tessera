import CheckIcon from '@mui/icons-material/Check'
import { Box } from '@mui/material'

const steps = ['Upload', 'Animations', 'Confirm']

export function StepIndicator({ step }: { step: number }) {
  return (
    <Box component="ol" aria-label="Sprite editing stages" sx={{ display: 'flex', alignItems: 'center', gap: 1, m: 0, ml: 3, p: 0, minHeight: 36 }}>
      {steps.map((label, index) => (
        <Box
          key={label} component="li" aria-current={index === step ? 'step' : undefined}
          sx={{
            display: 'flex', alignItems: 'center', gap: 1, px: 1, height: 32, borderRadius: '10px',
            fontSize: 13, fontWeight: 500, letterSpacing: 0,
            color: index === step ? '#79b8ff' : 'text.secondary',
            bgcolor: index === step ? 'rgba(93,158,255,0.14)' : 'transparent',
          }}
        >
          {index < step ? <CheckIcon sx={{ fontSize: 16 }} /> : index + 1}
          <Box component="span" sx={{ display: { xs: index === step ? 'inline' : 'none', md: 'inline' } }}>{label}</Box>
        </Box>
      ))}
    </Box>
  )
}
