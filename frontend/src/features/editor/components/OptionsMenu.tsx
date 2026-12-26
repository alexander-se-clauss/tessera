import MoreIcon from '@mui/icons-material/MoreHoriz'
import { Box, IconButton, Menu, MenuItem } from '@mui/material'
import { useState } from 'react'

export type MenuOption = {
  label: string
  /** A second, smaller line. */
  hint?: string
  isDestructive?: boolean
  /** Replaces the label after the first click. Only the second one does it. */
  confirmation?: string
  /** Replaces the label when it is done. The menu stays open to show it. */
  doneLabel?: string
  onChoose: () => void | Promise<void>
}

/** Rarely used actions of a panel or group, behind a button in its header. */
export function OptionsMenu({ label, options }: { label: string; options: MenuOption[] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  /** The option that waits for the second click, or that is done. */
  const [clicked, setClicked] = useState<string | null>(null)

  const choose = (option: MenuOption) => {
    if (option.confirmation && clicked !== option.label) {
      setClicked(option.label)
    } else if (option.doneLabel) {
      void Promise.resolve(option.onChoose()).then(() => setClicked(option.label), () => undefined)
    } else {
      setAnchor(null)
      void option.onChoose()
    }
  }

  return (
    <>
      <IconButton
        size="small" aria-label={label} aria-haspopup="menu" aria-expanded={anchor !== null}
        onClick={({ currentTarget }) => { setClicked(null); setAnchor(currentTarget) }}
        sx={{ width: 28, height: 28, flexShrink: 0, color: '#8b949e', '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.04)' } }}
      >
        <MoreIcon sx={{ fontSize: 16 }} />
      </IconButton>
      <Menu
        anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {options.map((option) => (
          <MenuItem key={option.label} onClick={() => choose(option)} sx={{ display: 'block', fontSize: 13, maxWidth: 300, whiteSpace: 'normal', ...(option.isDestructive && { color: 'error.light' }) }}>
            {(clicked === option.label && (option.confirmation ?? option.doneLabel)) || option.label}
            {option.hint && <Box component="span" sx={{ display: 'block', fontSize: 12, color: 'text.secondary' }}>{option.hint}</Box>}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
