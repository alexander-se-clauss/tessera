import CloseIcon from '@mui/icons-material/Close'
import ViewModuleIcon from '@mui/icons-material/ViewModule'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useEffect, useRef, type MouseEvent } from 'react'
import { placedRefs } from '../../../model/groupLayout'
import type { ExtractedTile, TileRef } from '../../../model/types'
import type { LayoutItem } from '../groupEdits'
import type { TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'

/** Size of a cell. In the grid, cells can be larger. */
const LAYOUT_CELL = 56
const LARGE_LAYOUT_CELL = 88
const LAYOUT_GAP = 8
const REMOVE_BUTTON = 'remove-tile'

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
  /** They are highlighted and scrolled into view. */
  addedTileIds: number[]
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
export function LayoutGrid({ tileRefs, tiles, width, height, isLarge, ...options }: LayoutGridProps & {
  width: number
  height: number
  /** Uses the free width for larger tiles. */
  isLarge: boolean
}) {
  const byId = new Map(tiles.map((tile) => [tile.id, tile]))
  const placed = placedRefs(tileRefs)
  const cells = Array.from({ length: Math.max(1, width * height) }, (_, index) => {
    const x = index % Math.max(1, width)
    const y = Math.floor(index / Math.max(1, width))
    return { x, y, ref: placed.find((ref) => ref.x === x && ref.y === y) }
  })

  return (
    <Box
      data-testid="layout"
      sx={{
        display: 'grid',
        gridTemplateColumns: `repeat(${Math.max(1, width)}, minmax(${LAYOUT_CELL}px, ${isLarge ? LARGE_LAYOUT_CELL : LAYOUT_CELL}px))`,
        gap: `${LAYOUT_GAP}px`,
        justifyContent: 'start',
      }}
    >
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
    <Box data-testid="unplaced-tiles" sx={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${LAYOUT_CELL}px)`, gap: `${LAYOUT_GAP}px` }}>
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
  addedTileIds,
  onDragStart,
  onDropItem,
  onRemove,
  onSelectTile,
  onOpenContextMenu,
}: LayoutCellProps) {
  const longPressTimerRef = useRef<number | null>(null)
  const cellRef = useRef<HTMLElement>(null)
  const isAdded = tile != null && addedTileIds.includes(tile.id)
  useEffect(() => {
    if (isAdded) cellRef.current?.scrollIntoView({ block: 'nearest' })
  }, [isAdded])
  const isSelected = tile != null && tile.id === selectedTileId
  const isHighlighted = tile != null && tile.id === highlightedTileId
  const isFading = tile != null && tile.id === fadingTileId
  const tileOverride = tile != null ? tileOverrides[String(tile.id)] : undefined
  const hasOverride = tileOverride != null
  return (
    <Box
      ref={cellRef}
      data-added={isAdded || undefined}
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
        aspectRatio: '1',
        minWidth: 0,
        borderRadius: '8px',
        border: isHighlighted || isAdded ? '1px solid rgba(93,158,255,0.85)' : isSelected ? '1px solid rgba(93,158,255,0.5)' : '1px dashed rgba(255,255,255,0.07)',
        background: isHighlighted || isAdded ? 'rgba(93,158,255,0.22)' : isSelected ? 'rgba(93,158,255,0.10)' : tile ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.01)',
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        cursor: tile ? (isPicking ? 'copy' : 'pointer') : 'default',
        opacity: isFading ? 0 : 1,
        [`&:hover .${REMOVE_BUTTON}, .${REMOVE_BUTTON}.Mui-focusVisible`]: { opacity: 1 },
        transition: 'opacity 200ms ease, border-color 300ms ease, background 300ms ease',
      }}
    >
      {tile ? (
        <>
          <Tooltip title="Remove from group">
            <IconButton
              size="small"
              className={REMOVE_BUTTON}
              onClick={(event) => {
                event.stopPropagation()
                onRemove(tile.id)
              }}
              sx={{
                // Without a mouse, the context menu removes the tile.
                '@media (hover: none)': { display: 'none' },
                opacity: 0,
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
            size="72%"
            blockedColors={tileOverride?.blockedColors ?? []}
            deletedPixels={tileOverride?.deletedPixels ?? []}
            draggable
            onDragStart={() => onDragStart({ tileId: tile.id, x, y })}
            sx={{ height: 'auto', aspectRatio: '1', cursor: isPicking ? 'copy' : 'grab' }}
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
