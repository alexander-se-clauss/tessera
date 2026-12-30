import { MenuItem, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { type DropChances, dropSummary, effectiveDrops, hasDrops, NO_DROPS } from '../model/drops'
import { DropFields } from './DropFields'

type Mode = 'inherit' | 'none' | 'custom'

type PlacementDropsProps = {
  /** What the placement follows without chances of its own. */
  defaults: DropChances | null | undefined
  /** Where the defaults are, such as "the enemy type". */
  source: string
  own: DropChances | null | undefined
  /** Null follows the defaults again. */
  onChange: (own: DropChances | null) => void
}

/** What a placed object or enemy drops. Needs a `key` for each placement. */
export function PlacementDrops({ defaults, source, own, onChange }: PlacementDropsProps) {
  // Custom chances can be 0 for a moment, which is stored like "No drops".
  const [isCustom, setIsCustom] = useState(own != null && hasDrops(own))
  const mode: Mode = own == null ? 'inherit' : isCustom || hasDrops(own) ? 'custom' : 'none'
  const choose = (next: Mode) => {
    setIsCustom(next === 'custom')
    onChange(next === 'inherit' ? null : next === 'none' ? NO_DROPS : effectiveDrops(defaults, own))
  }
  return (
    <>
      <TextField select label="Chances" fullWidth value={mode} onChange={({ target }) => choose(target.value as Mode)}>
        <MenuItem value="inherit">Inherit</MenuItem>
        <MenuItem value="none">No drops</MenuItem>
        <MenuItem value="custom">Custom</MenuItem>
      </TextField>
      {own != null && mode === 'custom'
        ? <DropFields value={own} onChange={(chances) => { setIsCustom(true); onChange(chances) }} />
        : mode === 'inherit' && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>From {source}: {dropSummary(effectiveDrops(defaults, own))}</Typography>}
    </>
  )
}
