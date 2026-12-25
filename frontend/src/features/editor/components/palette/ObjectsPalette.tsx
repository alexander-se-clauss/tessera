import { Box } from '@mui/material'
import type { Tileset, ObjectType } from '../../model/types'
import { objectTypeForTile } from '../../model/utils'
import { fallbackTiles, groupsForTab, isComposed, objectTypeTileIndex } from './tiles'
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
  const objectGroups = groupsForTab(activeTileset, 'objects')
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

  if (isComposed(activeTileset)) {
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
    </Box>
  )
}
