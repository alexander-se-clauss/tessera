import CloseIcon from '@mui/icons-material/Close'
import ViewModuleIcon from '@mui/icons-material/ViewModule'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useRef, type MouseEvent } from 'react'
import type { ExtractedTile, TileRef } from '../../../model/types'
import type { TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'

const LAYOUT_CELL = 56
const LAYOUT_GAP = 8

export function LayoutGrid({
  tileRefs,
  tiles,
  width,
  height,
  draggedItem,
  selectedTileId,
  tileOverrides,
  sourceImageUrl,
  tileWidth,
  tileHeight,
  highlightedTileId,
  fadingTileId,
  compact = false,
  onDragStart,
  onDropItem,
  onRemove,
  onSelectTile,
  onOpenContextMenu,
}: {
  tileRefs: TileRef[]
  tiles: ExtractedTile[]
  width: number
  height: number
  draggedItem: { tileId: number | null; x: number; y: number } | null
  selectedTileId: number | null
  tileOverrides: Record<string, TileOverride>
  sourceImageUrl?: string
  tileWidth: number
  tileHeight: number
  highlightedTileId: number | null
  fadingTileId: number | null
  compact?: boolean
  onDragStart: (item: { tileId: number | null; x: number; y: number } | null) => void
  onDropItem: (source: { tileId: number | null; x: number; y: number }, target: { tileId: number | null; x: number; y: number }) => void
  onRemove: (tileId: number) => void
  onSelectTile: (tileId: number | null) => void
  onOpenContextMenu: (tileId: number, event: MouseEvent<HTMLElement>, mobile?: boolean) => void
}) {
  const byId = new Map(tiles.map((tile) => [tile.id, tile]))
  const longPressTimerRef = useRef<number | null>(null)
  const cells = Array.from({ length: Math.max(1, width * height) }, (_, index) => {
    const x = index % Math.max(1, width)
    const y = Math.floor(index / Math.max(1, width))
    return { x, y, ref: tileRefs.find((ref) => ref.x === x && ref.y === y) ?? null }
  })

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, width)}, ${LAYOUT_CELL}px)`, gridAutoRows: `${LAYOUT_CELL}px`, gap: `${LAYOUT_GAP}px`, width: 'max-content', minWidth: compact ? 0 : '100%', justifyContent: 'start' }}>
      {cells.map((cell, index) => {
        const tile = cell.ref ? byId.get(cell.ref.tileId) : null
        const isSelected = tile != null && tile.id === selectedTileId
        const isHighlighted = tile != null && tile.id === highlightedTileId
        const isFading = tile != null && tile.id === fadingTileId
        const tileOverride = tile != null ? tileOverrides[String(tile.id)] : undefined
        const hasOverride = tileOverride != null
        return (
          <Box
            key={index}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (draggedItem) onDropItem(draggedItem, { tileId: cell.ref?.tileId ?? null, x: cell.x, y: cell.y })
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
              cursor: tile ? 'pointer' : 'default',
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
                  sourceImageUrl={sourceImageUrl}
                  sourceOffsetX={tileOverride?.sourceOffsetX ?? 0}
                  sourceOffsetY={tileOverride?.sourceOffsetY ?? 0}
                  blockedColors={tileOverride?.blockedColors ?? []}
                  deletedPixels={tileOverride?.deletedPixels ?? []}
                  draggable
                  onDragStart={() => onDragStart({ tileId: tile.id, x: cell.x, y: cell.y })}
                  sx={{ cursor: 'grab' }}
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
      })}
    </Box>
  )
}
