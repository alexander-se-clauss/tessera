import { Box } from '@mui/material'
import type { Tileset } from '../../model/types'
import { TileGroupGrid } from './TileGroupGrid'
import { groupsForTab } from './tiles'

type BackgroundPaletteProps = {
  activeTileset: Tileset | null
  selectedTileIndex: number | null
  onSelectTile: (tileIndex: number | null) => void
}

export function BackgroundPalette({ activeTileset, selectedTileIndex, onSelectTile }: BackgroundPaletteProps) {
  if (!activeTileset) return null
  return (
    <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.5 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, mb: 0.5 }}>
        {groupsForTab(activeTileset, 'background').map((group) => (
          <TileGroupGrid
            key={String(group.id)}
            group={group}
            tileset={activeTileset}
            selectedTileIndex={selectedTileIndex}
            onSelectTile={onSelectTile}
          />
        ))}
      </Box>
    </Box>
  )
}
