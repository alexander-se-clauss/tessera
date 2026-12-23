import { Box, Typography } from '@mui/material'
import type { Tileset } from '../../model/types'
import { isObjectGroup } from '../../model/utils'
import { sortGroups, tilesetGroups } from './tiles'
import { ComposedTileGroupGrid, TileGroupGrid, TileThumbnail } from './TileGroupGrid'

type BackgroundPaletteProps = {
  activeTileset: Tileset | null
  selectedTileIndex: number | null
  onSelectTile: (tileIndex: number | null) => void
}

export function BackgroundPalette({ activeTileset, selectedTileIndex, onSelectTile }: BackgroundPaletteProps) {
  if (activeTileset?.tileMap && Object.keys(activeTileset.tileMap).length > 0) {
    const terrainGroups = sortGroups(tilesetGroups(activeTileset).filter((group) => !isObjectGroup(group)))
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
  const realTiles = activeTileset?.tiles ?? []
  const tileByExtractedId = new Map(realTiles.map((tile) => [tile.extractedTileId, tile]))
  const terrainGroups = sortGroups(tilesetGroups(activeTileset).filter((group) => !isObjectGroup(group)) ?? [])
  const groupedExtractedIds = new Set(terrainGroups.flatMap((group) => (group.tileRefs ?? []).map((ref) => ref.tileId)))
  const objectExtractedIds = new Set(tilesetGroups(activeTileset).filter(isObjectGroup).flatMap((group) => (group.tileRefs ?? []).map((ref) => ref.tileId)) ?? [])
  const unassignedTiles = realTiles.filter((tile) => !groupedExtractedIds.has(tile.extractedTileId) && !objectExtractedIds.has(tile.extractedTileId))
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
        {unassignedTiles.length > 0 ? (
          <Box>
            <Typography sx={{ fontSize: 10, color: 'text.disabled', letterSpacing: '0.04em', px: 0.5, pt: 0.75, pb: 0.25, display: 'block' }}>
              Unassigned
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '2px', mb: 0.5 }}>
              {unassignedTiles.map((tile) => (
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
