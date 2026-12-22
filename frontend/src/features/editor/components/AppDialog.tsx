import CloseIcon from '@mui/icons-material/Close'
import { Box, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Tooltip } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'

type AppDialogProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  titleAdornment?: ReactNode
  actions?: ReactNode
  actionsJustify?: 'space-between' | 'flex-end' | 'flex-start'
  paperSx?: SxProps<Theme>
  contentSx?: SxProps<Theme>
  fullWidth?: boolean
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | false
  height?: string
  children: ReactNode
}

export function AppDialog({
  open,
  onClose,
  title,
  titleAdornment,
  actions,
  actionsJustify = 'space-between',
  paperSx,
  contentSx,
  fullWidth = true,
  maxWidth = 'xl',
  height,
  children,
}: AppDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth={fullWidth}
      maxWidth={maxWidth}
      slotProps={{
        paper: {
          sx: {
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            ...(height ? { height } : {}),
            ...paperSx,
          },
        },
      }}
    >
      <DialogTitle>
        {title}
        {titleAdornment}
        <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center' }}>
          <Tooltip title="Close">
            <IconButton
              size="small"
              onClick={onClose}
              sx={{ color: '#6a737d', '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.04)' } }}
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', pt: '20px !important', ...contentSx }}>
        {children}
      </DialogContent>

      {actions != null && (
        <DialogActions sx={{ justifyContent: actionsJustify }}>
          {actions}
        </DialogActions>
      )}
    </Dialog>
  )
}
