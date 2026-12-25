import CloseIcon from '@mui/icons-material/Close'
import { Alert, Box, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Tooltip } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'

type AppDialogProps = {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** False while Escape does something else than closing the dialog. */
  closesOnEscape?: boolean
  titleAdornment?: ReactNode
  /** Shown above the content when the last action failed. */
  error?: string | null
  /** Shown next to the error, usually a button to try again. */
  errorAction?: ReactNode
  actions?: ReactNode
  /** By default, the buttons of small dialogs are at the end, and the ones of large dialogs at both ends. */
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
  closesOnEscape = true,
  titleAdornment,
  error,
  errorAction,
  actions,
  actionsJustify,
  paperSx,
  contentSx,
  fullWidth = true,
  maxWidth = 'xl',
  height,
  children,
}: AppDialogProps) {
  const isSmall = maxWidth === 'xs' || maxWidth === 'sm'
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
      <DialogTitle component="div" sx={isSmall ? { fontSize: 20 } : undefined}>
        <Box component="h2" sx={{ m: 0, font: 'inherit', letterSpacing: 'inherit' }}>{title}</Box>
        {titleAdornment}
        <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center' }}>
          <Tooltip title={closesOnEscape ? 'Close (Esc)' : 'Close'} describeChild>
            <IconButton
              aria-label="Close"
              size="small"
              onClick={onClose}
              sx={{ color: '#6a737d', '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.04)' } }}
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </DialogTitle>

      {error ? (
        <Box sx={{ px: 3, pt: 1.5, flexShrink: 0 }}>
          <Alert severity="error" action={errorAction}>{error}</Alert>
        </Box>
      ) : null}

      <DialogContent sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', pt: '8px !important', ...contentSx }}>
        {children}
      </DialogContent>

      {actions != null && (
        <DialogActions sx={{ justifyContent: actionsJustify ?? (isSmall ? 'flex-end' : 'space-between') }}>
          {actions}
        </DialogActions>
      )}
    </Dialog>
  )
}
