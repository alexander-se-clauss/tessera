import { Box, Typography } from '@mui/material'
import { TileCanvas } from './TileCanvas'
import type { ObjectType, Tileset } from '../model/types'

type ObjectTypeThumbnailProps = {
  objectType: ObjectType
  tilesets: Tileset[]
  size?: number
}

export function ObjectTypeThumbnail({ objectType, tilesets, size = 32 }: ObjectTypeThumbnailProps) {
  const tileset = tilesets.find((candidate) => candidate.id === objectType.tilesetId)
  const tile = tileset?.tiles.find((candidate) => candidate.index === objectType.config.visual.tileIndex)
  const composedColumns = tileset ? Math.max(1, tileset.columns) : 1
  const composedCol = objectType.config.visual.tileIndex % composedColumns
  const composedRow = Math.floor(objectType.config.visual.tileIndex / composedColumns)
  const hasComposedTile = Boolean(tileset?.tileMap?.[`${composedCol},${composedRow}`])

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: 1,
        bgcolor: 'rgba(255,255,255,0.035)',
        border: '1px solid rgba(255,255,255,0.08)',
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {tile ? (
        <Box
          component="img"
          src={tile.imageUrl}
          alt={objectType.name}
          sx={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }}
        />
      ) : tileset && hasComposedTile ? (
        <TileCanvas
          imageUrl={tileset.imageUrl}
          section={{ col: composedCol, row: composedRow, tileWidth: tileset.tileWidth, tileHeight: tileset.tileHeight }}
          size={size}
          label={objectType.name}
          sx={{ width: '100%', height: '100%', display: 'block' }}
        />
      ) : (
        <Typography sx={{ fontSize: 10, color: 'rgba(220,230,245,0.44)' }}>?</Typography>
      )}
    </Box>
  )
}
