import { Box } from '@mui/material'
import type { Tileset, ObjectType } from '../../model/types'
import { objectTypeForTile } from '../../model/utils'
import { TileGroupGrid } from './TileGroupGrid'
import { groupsForTab, objectTypeTileIndex } from './tiles'

type ObjectsPaletteProps = {
  activeTileset: Tileset | null
  selectedTileIndex: number | null
  selectedObjectTypeId: string | null
  objectTypes: ObjectType[]
  onSelectTile: (tileIndex: number | null) => void
  onSelectObjectType: (objectTypeId: string | null) => void
}

export function ObjectsPalette({ activeTileset, selectedTileIndex, selectedObjectTypeId, objectTypes, onSelectTile, onSelectObjectType }: ObjectsPaletteProps) {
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

  if (!activeTileset) return null
  return (
    <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', px: 1, py: 0.75 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 1 }}>
        {groupsForTab(activeTileset, 'objects').map((group) => (
          <TileGroupGrid
            key={String(group.id)}
            group={group}
            tileset={activeTileset}
            selectedTileIndex={selectedObjectTileIndex}
            onSelectTile={selectTile}
          />
        ))}
      </Box>
    </Box>
  )
}
