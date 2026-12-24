import { Box } from '@mui/material'
import { TileCanvas } from './TileCanvas'
import type { TileRenderSource } from '../model/tileRenderSource'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'

export function TileImage({ source, alt, opacity = 1, absolute = false }: { source: TileRenderSource; alt: string; opacity?: number; absolute?: boolean }) {
  const { tileIndex, columns, tileWidth, tileHeight, pixels } = source
  if (tileIndex != null) {
    const section = columns && tileWidth && tileHeight
      ? { col: tileIndex % columns, row: Math.floor(tileIndex / columns), tileWidth, tileHeight, pixels }
      : null
    return (
      <TileCanvas
        imageUrl={source.imageUrl}
        section={section}
        size={MAP_CELL_SIZE}
        label={alt}
        sx={{ ...(absolute ? { position: 'absolute', inset: 0 } : null), width: '100%', height: '100%', display: 'block', opacity }}
      />
    )
  }

  return <Box component="img" src={source.imageUrl} alt={alt} draggable={false} sx={{ ...(absolute ? { position: 'absolute', inset: 0 } : null), width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated', opacity }} />
}
