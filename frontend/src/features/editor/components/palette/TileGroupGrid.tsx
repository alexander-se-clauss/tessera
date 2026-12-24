import { Box } from '@mui/material'
import { tileSection } from '../../model/tilePixels'
import type { Tileset } from '../../model/types'
import { TileCanvas, type TileCanvasProps } from '../TileCanvas'
import { groupGrid } from './tiles'

const tileSize = 42

export function TileGroupGrid({
  group,
  tileByExtractedId,
  selectedTileIndex,
  onSelectTile,
}: {
  group: Tileset['groups'][number]
  tileByExtractedId: Map<number, Tileset['tiles'][number]>
  selectedTileIndex: number | null
  onSelectTile: (tileIndex: number | null) => void
}) {
  const { width, positions } = groupGrid(group)
  const cells = positions.map(position => {
    const ref = group.tileRefs?.[position]
    return ref ? tileByExtractedId.get(ref.tileId) ?? null : null
  })

  return (
    <Box sx={{ flex: '0 0 auto' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${width}, ${tileSize}px)`, gap: '2px' }}>
        {cells.map((tile, index) => (
          tile ? (
              <TileThumbnail
                key={`${group.id}-${tile.index}`}
                imageUrl={tile.imageUrl}
                label={`Tile ${tile.index}`}
                selected={selectedTileIndex === tile.index}
                padding={4}
                onClick={() => onSelectTile(tile.index)}
              />
          ) : (
            <Box
              key={`${group.id}-empty-${index}`}
              sx={{
                width: tileSize,
                height: tileSize,
                outline: '1px solid rgba(255,255,255,0.025)',
                outlineOffset: '-1px',
                bgcolor: 'rgba(255,255,255,0.01)',
                p: '4px',
              }}
            />
          )
        ))}
      </Box>
    </Box>
  )
}

export function ComposedTileGroupGrid({
  group,
  tileset,
  selectedTileIndex,
  onSelectTile,
}: {
  group: Tileset['groups'][number]
  tileset: Tileset
  selectedTileIndex: number | null
  onSelectTile: (tileIndex: number | null) => void
}) {
  const slots = group.tiles ?? []
  const { width, positions } = groupGrid(group, slots.length)
  const cells = positions.map(position => position >= 0 ? slots[position] ?? null : null)

  return (
    <Box sx={{ flex: '0 0 auto' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${width}, ${tileSize}px)`, gap: '2px' }}>
        {cells.map((slot, index) => {
          if (!slot) {
            return (
              <Box
                key={`${group.id}-empty-${index}`}
                sx={{
                  width: tileSize,
                  height: tileSize,
                  outline: '1px solid rgba(255,255,255,0.025)',
                  outlineOffset: '-1px',
                  bgcolor: 'rgba(255,255,255,0.01)',
                  p: '4px',
                }}
              />
            )
          }
          const [col, row] = slot.split(',').map(Number)
          const tileIndex = row * tileset.columns + col
          return (
            <TileThumbnail
              key={`${group.id}-${slot}-${index}`}
              imageUrl={tileset.imageUrl}
              label={`Tile ${tileIndex}`}
              section={tileSection(tileset, col, row)}
              selected={selectedTileIndex === tileIndex}
              onClick={() => onSelectTile(tileIndex)}
            />
          )
        })}
      </Box>
    </Box>
  )
}

export function TileThumbnail({ selected, padding = 0, onClick, ...image }: Omit<TileCanvasProps, 'size'> & {
  selected: boolean
  padding?: number
}) {
  return (
    <TileCanvas
      {...image}
      size={tileSize}
      onClick={onClick}
      sx={{
        width: tileSize,
        height: tileSize,
        p: `${padding}px`,
        cursor: 'pointer',
        outline: selected ? '2px solid #388bfd' : '1px solid rgba(255,255,255,0.06)',
        outlineOffset: selected ? '-2px' : '-1px',
        bgcolor: 'rgba(255,255,255,0.025)',
        boxSizing: 'border-box',
      }}
    />
  )
}
