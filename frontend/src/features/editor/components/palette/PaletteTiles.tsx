import { Box, ButtonBase } from '@mui/material'
import type { ReactNode } from 'react'

/** The area for the tiles of a palette. It starts at the top left and scrolls if they do not fit. */
export function PaletteTiles({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box role="group" aria-label={label} sx={{ height: '100%', display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start', gap: 1, px: 1.5, py: 1.5, overflowY: 'auto', scrollbarWidth: 'thin' }}>
      {children}
    </Box>
  )
}

type PaletteTileProps = {
  name: string
  picture: ReactNode
  isChosen: boolean
  /** For names that can be too long for the tile. */
  title?: string
  onChoose: () => void
}

/** Something that the brush can place: a picture above its name. */
export function PaletteTile({ name, picture, isChosen, title, onChoose }: PaletteTileProps) {
  return (
    <ButtonBase
      title={title} aria-label={name} aria-pressed={isChosen} onClick={onChoose}
      sx={{
        width: 80, height: 72, px: 0.5, flexDirection: 'column', gap: 0.5, borderRadius: '10px', border: '1px solid',
        borderColor: isChosen ? 'rgba(93,158,255,0.35)' : 'rgba(255,255,255,0.035)',
        background: isChosen ? 'rgba(93,158,255,0.22)' : 'rgba(255,255,255,0.025)',
        '&:hover': { background: isChosen ? 'rgba(93,158,255,0.28)' : 'rgba(255,255,255,0.055)' },
        '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '-2px' },
      }}
    >
      <Box component="span" sx={{ width: 40, height: 40, display: 'grid', placeItems: 'center' }}>{picture}</Box>
      <Box component="span" sx={{ maxWidth: '100%', fontSize: 12, color: 'rgba(220,230,245,0.72)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Box>
    </ButtonBase>
  )
}
