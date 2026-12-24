import CloseIcon from '@mui/icons-material/Close'
import ViewModuleIcon from '@mui/icons-material/ViewModule'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useRef, type MouseEvent } from 'react'
import { placedRefs } from '../../../model/groupLayout'
import type { ExtractedTile, TileRef } from '../../../model/types'
import type { LayoutItem } from '../groupEdits'
import type { TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'

const LAYOUT_CELL = 56
const LAYOUT_GAP = 8

export type LayoutCellOptions = {
  draggedItem: LayoutItem | null
  selectedTileId: number | null
  /** A click takes the tile for something else instead of selecting it. */
  isPicking: boolean
  tileOverrides: Record<string, TileOverride>
  tileWidth: number
  tileHeight: number
  highlightedTileId: number | null
  fadingTileId: number | null
  onDragStart: (item: LayoutItem | null) => void
  onDropItem: (source: LayoutItem, target: LayoutItem) => void
  onRemove: (tileId: number) => void
  onSelectTile: (tileId: number | null) => void
  onOpenContextMenu: (tileId: number, event: MouseEvent<HTMLElement>, mobile?: boolean) => void
}

type LayoutGridProps = LayoutCellOptions & {
  tileRefs: TileRef[]
  tiles: ExtractedTile[]
}

/** The cells of a group. */
export function LayoutGrid({ tileRefs, tiles, width, height, ...options }: LayoutGridProps & { width: number; height: number }) {
  const byId = new Map(tiles.map((tile) => [tile.id, tile]))
  const placed = placedRefs(tileRefs)
  const cells = Array.from({ length: Math.max(1, width * height) }, (_, index) => {
    const x = index % Math.max(1, width)
    const y = Math.floor(index / Math.max(1, width))
    return { x, y, ref: placed.find((ref) => ref.x === x && ref.y === y) }
  })

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, width)}, ${LAYOUT_CELL}px)`, gridAutoRows: `${LAYOUT_CELL}px`, gap: `${LAYOUT_GAP}px`, width: 'max-content', minWidth: '100%', justifyContent: 'start' }}>
      {cells.map(({ x, y, ref }, index) => (
        <LayoutCell key={index} x={x} y={y} tile={ref ? byId.get(ref.tileId) ?? null : null} {...options} />
      ))}
    </Box>
  )
}

/** Tiles that are outside of the size of the group. They can be dragged back into the grid. */
export function UnplacedTiles({ tileRefs, tiles, ...options }: LayoutGridProps) {
  const byId = new Map(tiles.map((tile) => [tile.id, tile]))
  return (
    <Box data-testid="unplaced-tiles" sx={{ display: 'flex', flexWrap: 'wrap', gap: `${LAYOUT_GAP}px`, pt: 1, pr: 1 }}>
      {tileRefs.filter((ref) => ref.unplaced).map(({ tileId, x, y }) => (
        <LayoutCell key={tileId} x={x} y={y} tile={byId.get(tileId) ?? null} {...options} onDropItem={undefined} />
      ))}
    </Box>
  )
}

type LayoutCellProps = Omit<LayoutCellOptions, 'onDropItem'> & {
  x: number
  y: number
  tile: ExtractedTile | null
  /** Without it, nothing can be dropped here. */
  onDropItem?: LayoutCellOptions['onDropItem']
}

function LayoutCell({
  x,
  y,
  tile,
  draggedItem,
  selectedTileId,
  isPicking,
  tileOverrides,
  tileWidth,
  tileHeight,
  highlightedTileId,
  fadingTileId,
  onDragStart,
  onDropItem,
  onRemove,
  onSelectTile,
  onOpenContextMenu,
}: LayoutCellProps) {
  const longPressTimerRef = useRef<number | null>(null)
  const isSelected = tile != null && tile.id === selectedTileId
  const isHighlighted = tile != null && tile.id === highlightedTileId
  const isFading = tile != null && tile.id === fadingTileId
  const tileOverride = tile != null ? tileOverrides[String(tile.id)] : undefined
  const hasOverride = tileOverride != null
  return (
    <Box
      onDragOver={(event) => { if (onDropItem) event.preventDefault() }}
      onDrop={() => {
        if (draggedItem && onDropItem) onDropItem(draggedItem, { tileId: tile?.id ?? null, x, y })
        onDragStart(null)
      }}
      onClick={(event) => {
        event.stopPropagation()
        onSelectTile(tile?.id ?? null)
      }}
      onContextMenu={(event) => {
        if (!tile) return
        event.preventDefault()
        onOpenContextMenu(tile.id, event)
      }}
      onTouchStart={(event) => {
        if (!tile) return
        const target = event.currentTarget
        longPressTimerRef.current = window.setTimeout(() => {
          onOpenContextMenu(tile.id, event as unknown as MouseEvent<HTMLElement>, true)
          target.blur()
        }, 500)
      }}
      onTouchEnd={() => {
        if (longPressTimerRef.current != null) window.clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = null
      }}
      onTouchMove={() => {
        if (longPressTimerRef.current != null) window.clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = null
      }}
      sx={{
        width: 56,
        height: 56,
        borderRadius: '4px',
        border: isHighlighted ? '1px solid rgba(77,156,255,0.85)' : isSelected ? '1px solid rgba(93,158,255,0.5)' : '1px dashed rgba(255,255,255,0.07)',
        background: isHighlighted ? 'rgba(77,156,255,0.16)' : isSelected ? 'rgba(93,158,255,0.10)' : tile ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.01)',
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        cursor: tile ? (isPicking ? 'copy' : 'pointer') : 'default',
        opacity: isFading ? 0 : 1,
        transition: 'opacity 200ms ease, border-color 120ms ease, background 120ms ease',
      }}
    >
      {tile ? (
        <>
          <Tooltip title="Remove from group">
            <IconButton
              size="small"
              onClick={(event) => {
                event.stopPropagation()
                onRemove(tile.id)
              }}
              sx={{
                position: 'absolute',
                top: -8,
                right: -8,
                width: 22,
                height: 22,
                background: 'rgba(18,24,32,0.92)',
                color: '#8b949e',
                '&:hover': { color: '#ff7b72', background: 'rgba(18,24,32,0.98)' },
              }}
            >
              <CloseIcon sx={{ fontSize: 12 }} />
            </IconButton>
          </Tooltip>
          <TilePreviewImage
            tile={tile}
            tileWidth={tileWidth}
            tileHeight={tileHeight}
            size={40}
            sourceOffsetX={tileOverride?.sourceOffsetX ?? 0}
            sourceOffsetY={tileOverride?.sourceOffsetY ?? 0}
            blockedColors={tileOverride?.blockedColors ?? []}
            deletedPixels={tileOverride?.deletedPixels ?? []}
            draggable
            onDragStart={() => onDragStart({ tileId: tile.id, x, y })}
            sx={{ cursor: isPicking ? 'copy' : 'grab' }}
          />
          {hasOverride ? (
            <Box sx={{ position: 'absolute', bottom: 4, left: 4, width: 6, height: 6, borderRadius: '999px', bgcolor: '#5d9eff' }} />
          ) : null}
        </>
      ) : (
        <ViewModuleIcon sx={{ fontSize: 14, color: 'rgba(220,230,245,0.18)' }} />
      )}
    </Box>
  )
}
