import EastIcon from '@mui/icons-material/East'
import LinkIcon from '@mui/icons-material/Link'
import NorthIcon from '@mui/icons-material/North'
import SouthIcon from '@mui/icons-material/South'
import WestIcon from '@mui/icons-material/West'
import { Box, ButtonBase } from '@mui/material'
import { FACINGS, type Facing } from '../../model/spriteActions'
import { facingLabel } from '../model/actionDraft'
import { choiceSx } from './action/actionStyles'

const icons = { up: NorthIcon, down: SouthIcon, left: WestIcon, right: EastIcon }

type Props = {
  selected: Facing
  onSelect: (side: Facing) => void
  status: (side: Facing) => 'missing' | 'empty' | 'linked' | 'ready' | 'invalid'
}

export function DirectionPicker({ selected, onSelect, status }: Props) {
  return (
    <Box role="group" aria-label="Direction" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.5, flexShrink: 0 }}>
      {FACINGS.map(side => {
        const mode = status(side)
        const Icon = mode === 'linked' ? LinkIcon : icons[side]
        const label = facingLabel(side)
        return (
          <ButtonBase
            key={side} aria-label={label} aria-pressed={selected === side} disabled={mode === 'missing'}
            aria-invalid={mode === 'invalid'} onClick={() => onSelect(side)}
            sx={{ ...choiceSx(selected === side), px: 0.5, opacity: mode === 'missing' ? 0.35 : mode === 'empty' && selected !== side ? 0.55 : 1 }}
          >
            <Icon sx={{ fontSize: 14 }} color={mode === 'invalid' ? 'error' : 'inherit'} />{label}
          </ButtonBase>
        )
      })}
    </Box>
  )
}
