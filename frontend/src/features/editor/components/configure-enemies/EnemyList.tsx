import AddIcon from '@mui/icons-material/Add'
import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import { rowSx } from '../actor-settings/rowStyles'
import { FittedSpriteFrame } from '../actor-settings/SpriteFrameCanvas'
import type { SpriteFrameSource } from '../actor-settings/types'
import { sectionLabelSx } from '../assetDialogStyles'
import { ProblemMark } from '../ProblemMark'

export type EnemyRow = {
  key: string
  name: string
  /** Null if the sprite is missing. */
  frame: SpriteFrameSource | null
  isUnsaved: boolean
  /** An attack lost something that it uses. */
  isBroken?: boolean
}

type EnemyListProps = {
  rows: EnemyRow[]
  selectedKey: string | null
  onSelect: (key: string) => void
  onCreate: () => void
}

/** The enemy types of the project. */
export function EnemyList({ rows, selectedKey, onSelect, onCreate }: EnemyListProps) {
  return (
    <Box sx={panelSx}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 24, flexShrink: 0 }}>
        <Typography sx={sectionLabelSx}>Enemies</Typography>
        <Tooltip title="New enemy">
          <IconButton size="small" aria-label="New enemy" onClick={onCreate} sx={{ width: 28, height: 28, color: '#8b949e' }}><AddIcon sx={{ fontSize: 18 }} /></IconButton>
        </Tooltip>
      </Box>
      {rows.length === 0 ? (
        <Typography sx={hintSx}>This project has no enemies.</Typography>
      ) : (
        <Box role="group" aria-label="Enemies" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minHeight: 0, maxHeight: { xs: 232, md: 'none' }, overflowY: 'auto', scrollbarWidth: 'thin' }}>
          {rows.map(({ key, name, frame, isUnsaved, isBroken }) => (
            <ButtonBase key={key} title={name} aria-pressed={key === selectedKey} onClick={() => onSelect(key)} sx={{ ...rowSx(key === selectedKey), flexShrink: 0 }}>
              <Box component="span" sx={{ width: 24, height: 24, flexShrink: 0, display: 'grid', placeItems: 'center' }}><FittedSpriteFrame frame={frame} size={24} /></Box>
              <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Box>
              {isBroken && <ProblemMark problem="repair" />}
              {isUnsaved && <Box component="span" role="img" aria-label="Not saved" title="Not saved" sx={{ width: 6, height: 6, flexShrink: 0, borderRadius: '999px', bgcolor: '#5d9eff' }} />}
            </ButtonBase>
          ))}
        </Box>
      )}
    </Box>
  )
}
