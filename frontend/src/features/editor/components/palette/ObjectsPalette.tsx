import { Box, Typography } from '@mui/material'
import type { Tileset, ObjectType } from '../../model/types'
import { isObjectGroup, objectTypeForTile } from '../../model/utils'
import { fallbackTiles, objectTypeTileIndex, sortGroups, tilesetGroups, tilesetMode } from './tiles'
import { ComposedTileGroupGrid, TileGroupGrid, TileThumbnail } from './TileGroupGrid'

type ObjectsPaletteProps = {
  activeTileset: Tileset | null
  selectedTileIndex: number | null
  selectedObjectTypeId: string | null
  objectTypes: ObjectType[]
  onSelectTile: (tileIndex: number | null) => void
  onSelectObjectType: (objectTypeId: string | null) => void
}

export function ObjectsPalette({ activeTileset, selectedTileIndex, selectedObjectTypeId, objectTypes, onSelectTile, onSelectObjectType }: ObjectsPaletteProps) {
  const activeTilesetIsObject = activeTileset ? tilesetMode(activeTileset) === 'object' : false
  const groups = tilesetGroups(activeTileset)
  const objectGroups = sortGroups(activeTilesetIsObject ? groups : groups.filter(isObjectGroup))
  const selectedObjectType = objectTypes.find((objectType) => String(objectType.id) === String(selectedObjectTypeId))
  const selectedObjectTileIndex = selectedTileIndex ?? objectTypeTileIndex(selectedObjectType)

  function selectTile(tileIndex: number | null) {
    if (tileIndex == null) return
    const objectType = objectTypeForTile(objectTypes, activeTileset?.id, tileIndex)
    if (objectType) {
      onSelectObjectType(objectType.id)
    } else {
      onSelectObjectType(null)
      onSelectTile(tileIndex)
    }
  }

  if (activeTileset?.tileMap && Object.keys(activeTileset.tileMap).length > 0) {
    return (
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.75 }}>
        {objectGroups.length > 0 ? (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, mb: 0 }}>
            {objectGroups.map((group) => (
              <ComposedTileGroupGrid
                key={String(group.id)}
                group={group}
                tileset={activeTileset}
                selectedTileIndex={selectedObjectTileIndex}
                onSelectTile={selectTile}
              />
            ))}
          </Box>
        ) : null}
      </Box>
    )
  }
  const realTiles = activeTileset?.tiles ?? []
  const tileByExtractedId = new Map(realTiles.map((tile) => [tile.extractedTileId, tile]))
  const fallbackObjectTiles = objectGroups.length ? [] : fallbackTiles(activeTileset, objectTypes)

  return (
    <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.75 }}>
      {objectGroups.length > 0 ? (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1, mb: 0 }}>
          {objectGroups.map((group) => (
            <TileGroupGrid
              key={group.id}
              group={group}
              tileByExtractedId={tileByExtractedId}
              selectedTileIndex={selectedObjectTileIndex}
              onSelectTile={selectTile}
            />
          ))}
        </Box>
      ) : null}
      {fallbackObjectTiles.length > 0 ? (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0, mb: 0 }}>
          {fallbackObjectTiles.map((tile) => (
            <TileThumbnail
              key={`object-${tile.index}`}
              imageUrl={tile.imageUrl}
              label={`Tile ${tile.index}`}
              selected={selectedTileIndex === tile.index || objectTypes.some((objectType) => String(objectType.id) === String(selectedObjectTypeId) && objectTypeTileIndex(objectType) === tile.index)}
              padding={4}
              onClick={() => selectTile(tile.index)}
            />
          ))}
        </Box>
      ) : null}
      {objectGroups.length === 0 && fallbackObjectTiles.length === 0 ? (
        <Typography sx={{ px: 0.5, py: 1, fontSize: 11, color: 'text.disabled' }}>No object tiles</Typography>
      ) : null}
    </Box>
  )
}
