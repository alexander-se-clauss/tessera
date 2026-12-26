import { IconButton, Tooltip } from '@mui/material'
import type { ReactNode } from 'react'

type HeaderButtonProps = {
  label: string
  /** Tells why the button is disabled. */
  hint?: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

/** A small button in the header of a list. */
export function HeaderButton({ label, hint, disabled, onClick, children }: HeaderButtonProps) {
  return (
    <Tooltip title={hint ?? label}>
      <span>
        <IconButton size="small" aria-label={label} disabled={disabled} onClick={onClick} sx={{ width: 24, height: 24, color: '#8b949e', '&.Mui-disabled': { color: 'rgba(139,148,158,0.35)' } }}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  )
}
