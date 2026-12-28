import { Box, Typography } from '@mui/material'
import { slotOfTile } from '../model/tileSlots'
import type { ObjectType, Tileset } from '../model/types'
import { TilePicture } from './TilePicture'

type ObjectTypeThumbnailProps = {
  objectType: ObjectType
  tilesets: Tileset[]
  size?: number
}

export function ObjectTypeThumbnail({ objectType, tilesets, size = 32 }: ObjectTypeThumbnailProps) {
  const tileset = tilesets.find((candidate) => candidate.id === objectType.tilesetId)
  const { tileIndex } = objectType.config.visual
  const hasPicture = tileset && (tileset.tiles.some(({ index }) => index === tileIndex) || slotOfTile(tileIndex, tileset.columns) in (tileset.tileMap ?? {}))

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
      {hasPicture
        ? <TilePicture tileset={tileset} tileIndex={tileIndex} size={size} label={objectType.name} />
        : <Typography sx={{ fontSize: 10, color: 'rgba(220,230,245,0.44)' }}>?</Typography>}
    </Box>
  )
}
