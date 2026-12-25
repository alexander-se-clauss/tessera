import { Box, Typography } from '@mui/material'
import type { Tileset } from '../../model/types'
import { groupsForTab, isComposed, unassignedTiles } from './tiles'
import { ComposedTileGroupGrid, TileGroupGrid, TileThumbnail } from './TileGroupGrid'

type BackgroundPaletteProps = {
  activeTileset: Tileset | null
  selectedTileIndex: number | null
  onSelectTile: (tileIndex: number | null) => void
}

export function BackgroundPalette({ activeTileset, selectedTileIndex, onSelectTile }: BackgroundPaletteProps) {
  const terrainGroups = groupsForTab(activeTileset, 'background')
  if (isComposed(activeTileset)) {
    return (
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.5 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, mb: 0.5 }}>
          {terrainGroups.map((group) => (
            <ComposedTileGroupGrid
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
  const tileByExtractedId = new Map(activeTileset?.tiles?.map((tile) => [tile.extractedTileId, tile]))
  const unassigned = unassignedTiles(activeTileset)
  return (
    <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.5 }}>
        {terrainGroups.length > 0 ? (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, mb: 0.5 }}>
            {terrainGroups.map((group) => (
              <TileGroupGrid
                key={group.id}
                group={group}
                tileByExtractedId={tileByExtractedId}
                selectedTileIndex={selectedTileIndex}
                onSelectTile={onSelectTile}
              />
            ))}
          </Box>
        ) : null}
        {unassigned.length > 0 ? (
          <Box>
            <Typography sx={{ fontSize: 10, color: 'text.disabled', letterSpacing: '0.04em', px: 0.5, pt: 0.75, pb: 0.25, display: 'block' }}>
              Unassigned
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '2px', mb: 0.5 }}>
              {unassigned.map((tile) => (
                <TileThumbnail
                  key={tile.index}
                  imageUrl={tile.imageUrl}
                  label={`Tile ${tile.index}`}
                  selected={selectedTileIndex === tile.index}
                  onClick={() => onSelectTile(tile.index)}
                />
              ))}
            </Box>
          </Box>
        ) : null}
      </Box>
  )
}
