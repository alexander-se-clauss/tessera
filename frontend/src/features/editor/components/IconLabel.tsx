import { Box } from '@mui/material'
import type { ReactNode } from 'react'

const pictureSx = (size: number) => ({
  width: size, height: size, flexShrink: 0, placeItems: 'center', overflow: 'hidden', color: 'rgba(220,230,245,0.72)',
  // Type icons are a little smaller than game graphics, which often have an empty border.
  '& svg': { fontSize: size - 4 },
})

type IconLabelProps = {
  /** Null keeps its space, so that names below each other stay aligned. */
  icon: ReactNode
  /** Width and height of the area for the icon. */
  size?: number
  /** The name. It is shortened if there is not enough space. */
  children: ReactNode
}

/** A picture in front of a name, for rows and options. Screen readers only get the name. */
export function IconLabel({ icon, size = 24, children }: IconLabelProps) {
  return (
    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Box component="span" aria-hidden sx={{ ...pictureSx(size), display: 'grid' }}>{icon}</Box>
      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{children}</Box>
    </Box>
  )
}

/** A small picture inside of a text, in front of the word that it belongs to. */
export function InlineIcon({ children }: { children: ReactNode }) {
  return <Box component="span" aria-hidden sx={{ ...pictureSx(16), display: 'inline-grid', verticalAlign: 'middle', mr: 0.5 }}>{children}</Box>
}
