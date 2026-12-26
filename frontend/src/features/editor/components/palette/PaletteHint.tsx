import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { ListState } from '../../hooks/useEditorSession'
import type { ObjectType, Tileset } from '../../model/types'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { hasTilesForTab, type PaletteTab } from './tiles'

export type PaletteActions = {
  onRetryLoadTilesets: () => void
  onCreateTileset: (type: 'background' | 'object') => void
  /** Imports tiles into the active tileset. */
  onImportTiles: () => void
}

type PaletteHintOptions = PaletteActions & {
  tab: PaletteTab
  tilesetListState: ListState
  /** The tilesets that can be chosen in this tab. */
  tilesets: Tileset[]
  activeTileset: Tileset | null
  objectTypes: ObjectType[]
}

type Hint = { text: string; action?: { label: string; onClick: () => void } }

/** Why there is nothing to paint with and what to do next, or null if there are tiles or if this is not known yet. */
function hintFor({ tab, tilesetListState, tilesets, activeTileset, objectTypes, ...actions }: PaletteHintOptions): Hint | null {
  if (tilesetListState === 'loading') return null
  if (tilesetListState === 'failed') {
    return { text: 'Could not load the tilesets.', action: { label: 'Try again', onClick: actions.onRetryLoadTilesets } }
  }
  if (tilesets.length === 0) {
    const type = tab === 'objects' ? 'object' : 'background'
    return { text: `There is no ${type} tileset yet.`, action: { label: 'New tileset', onClick: () => actions.onCreateTileset(type) } }
  }
  const tileset = tilesets.find(({ id }) => id === activeTileset?.id)
  if (!tileset) return { text: 'No tileset is selected. Choose one at the top right.' }
  if (hasTilesForTab(tileset, tab, objectTypes)) return null
  return { text: `"${tileset.name}" has no tiles for this tab yet.`, action: { label: 'Add tiles', onClick: actions.onImportTiles } }
}

/** A message in place of a palette, with the next step. */
export function PaletteMessage({ text, action, isError = false }: Hint & { isError?: boolean }) {
  return (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1.5, px: 2, textAlign: 'center' }}>
      <Typography role={isError ? 'alert' : undefined} sx={{ fontSize: 13, color: 'rgba(220,230,245,0.72)' }}>{text}</Typography>
      {action && <Button onClick={action.onClick} sx={dialogSecondaryButtonSx}>{action.label}</Button>}
    </Box>
  )
}

/** Shows the palette, or why it would be empty. */
export function PaletteOrHint({ children, ...options }: PaletteHintOptions & { children: ReactNode }) {
  const hint = hintFor(options)
  return hint ? <PaletteMessage {...hint} isError={options.tilesetListState === 'failed'} /> : children
}
