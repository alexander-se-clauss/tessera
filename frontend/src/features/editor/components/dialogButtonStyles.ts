import type { SxProps, Theme } from '@mui/material/styles'
import { editorTokens } from '../../../app/theme'

export const dialogPrimaryButtonSx: SxProps<Theme> = {
  fontWeight: 500,
  px: 2,
  height: editorTokens.control.height,
  borderRadius: `${editorTokens.control.radius}px`,
  bgcolor: 'rgba(93,158,255,0.16)',
  border: '1px solid rgba(93,158,255,0.22)',
  color: '#79b8ff',
  boxShadow: 'none',
  '&:hover': { bgcolor: 'rgba(93,158,255,0.22)', boxShadow: 'none' },
  '&.Mui-disabled': { opacity: 0.38 },
}

export const dialogSecondaryButtonSx: SxProps<Theme> = {
  height: editorTokens.control.height,
  px: 1.75,
  bgcolor: 'transparent',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: `${editorTokens.control.radius}px`,
  color: '#8b949e',
  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.12)' },
}

export const dialogCancelButtonSx: SxProps<Theme> = {
  height: editorTokens.control.height,
  px: 1.75,
  color: '#6a737d',
  borderRadius: `${editorTokens.control.radius}px`,
  '&:hover': { color: '#8b949e', background: 'rgba(255,255,255,0.04)' },
}
