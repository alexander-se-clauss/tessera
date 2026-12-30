import { Box, Button, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import type { GameMap, SelectedArea } from '../model/types'
import { normalizeSelectedArea } from '../model/utils'
import { findNeighborMaps, NEIGHBOR_CORNERS } from '../model/mapNeighbors'
import type { ListState } from '../hooks/useEditorSession'
import type { MapLoadState } from '../hooks/useMapAutosave'
import { dialogPrimaryButtonSx } from './dialogButtonStyles'
import { CANVAS_TOOLS_SPACE } from './EditorToolbar'
import { MapCellGrid, type MapCellInputs } from './MapCellGrid'
import { MapCursor, type MapKeyboardActions } from './MapCursor'
import { NeighborMapPreview, NEIGHBOR_PREVIEW_TILES } from './NeighborMapPreview'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { rectangleCanvasPatternSx } from '../theme/canvasPattern'

const NEIGHBOR_PREVIEW_GAP = 16
const titleSx = { fontSize: 14, fontWeight: 600, color: 'text.primary', mb: 0.75 }
const textSx = { fontSize: 12, color: 'text.secondary' }

type MapEditorAreaProps = MapCellInputs & MapKeyboardActions & {
  activeMap: GameMap | null
  /** Whether a toolbar floats at the top, too. */
  hasTopTools?: boolean
  /** Why there is no `activeMap` although one is selected. */
  loadState: MapLoadState | null
  onRetryLoad: () => void
  maps: GameMap[]
  mapListState: ListState
  onRetryLoadMaps: () => void
  onCreateMap: () => void
  selectedArea: SelectedArea | null
  onCellContextMenu: (mouseX: number, mouseY: number, cellX: number, cellY: number) => void
  onMapLeave: () => void
  onSelectMap?: (mapId: number) => void
  /** Drawn above the cells. */
  overlay?: ReactNode
}

export function MapEditorArea({
  activeMap, hasTopTools = false, loadState, onRetryLoad, maps, mapListState, onRetryLoadMaps, onCreateMap, selectedArea, onCellContextMenu, onMapLeave, onSelectMap, onUseCell, onOpenCellMenu, overlay, ...cellInputs
}: MapEditorAreaProps) {
  const { tilesets } = cellInputs
  if (!activeMap) {
    return (
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          ...rectangleCanvasPatternSx,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 3,
          textAlign: 'center',
        }}
      >
        {mapListState === 'loading' ? (
          <Loading text="Loading maps…" />
        ) : mapListState === 'failed' ? (
          <LoadError title="Could not load the maps" text="Check your connection and try again." onRetry={onRetryLoadMaps} />
        ) : loadState === 'loading' ? (
          <Loading text="Loading map…" />
        ) : loadState === 'failed' ? (
          <LoadError title="Could not load the map" text="Check your connection and try again, or select another map." onRetry={onRetryLoad} />
        ) : maps.length > 0 ? (
          <Box>
            <Typography sx={titleSx}>Select a map</Typography>
            <Typography sx={textSx}>Choose one from the list on the left.</Typography>
          </Box>
        ) : (
          <Box>
            <Typography sx={titleSx}>Start with a map</Typography>
            <Typography sx={{ ...textSx, mb: 2 }}>A game is made of maps. Paint the first one with your own tiles.</Typography>
            <Button variant="contained" onClick={onCreateMap} sx={dialogPrimaryButtonSx}>Create map</Button>
          </Box>
        )}
      </Box>
    )
  }

  const mapCols = activeMap.width
  const mapRows = activeMap.height
  const previewSizePx = NEIGHBOR_PREVIEW_TILES * MAP_CELL_SIZE
  const centerWidth = mapCols * MAP_CELL_SIZE
  const centerHeight = mapRows * MAP_CELL_SIZE
  const neighborMaps = findNeighborMaps(activeMap, maps)

  return (
    <Box sx={{ flex: 1, width: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: 0 }}>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: 'auto',
          display: 'flex',
          ...rectangleCanvasPatternSx,
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          const cell = (event.target as HTMLElement).closest('[data-cx]') as HTMLElement | null
          if (cell) onCellContextMenu(event.clientX, event.clientY, Number(cell.dataset.cx), Number(cell.dataset.cy))
        }}
        onDragStart={(event) => event.preventDefault()}
      >
        <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', p: 3, pt: hasTopTools ? `${CANVAS_TOOLS_SPACE}px` : 3, pb: `${CANVAS_TOOLS_SPACE}px`, minWidth: 'max-content', minHeight: 'max-content' }}>
          <Box sx={{ position: 'relative', width: centerWidth, height: centerHeight, flexShrink: 0, overflow: 'visible' }}>
            {neighborMaps.west ? (
              <NeighborMapPreview map={neighborMaps.west} tilesets={tilesets} side="west" sx={{ left: -(previewSizePx + NEIGHBOR_PREVIEW_GAP), top: 0, width: previewSizePx, height: centerHeight }} onSelectMap={onSelectMap} />
            ) : null}
            {neighborMaps.east ? (
              <NeighborMapPreview map={neighborMaps.east} tilesets={tilesets} side="east" sx={{ left: centerWidth + NEIGHBOR_PREVIEW_GAP, top: 0, width: previewSizePx, height: centerHeight }} onSelectMap={onSelectMap} />
            ) : null}
            {neighborMaps.north ? (
              <NeighborMapPreview map={neighborMaps.north} tilesets={tilesets} side="north" sx={{ left: 0, top: -(previewSizePx + NEIGHBOR_PREVIEW_GAP), width: centerWidth, height: previewSizePx }} onSelectMap={onSelectMap} />
            ) : null}
            {neighborMaps.south ? (
              <NeighborMapPreview map={neighborMaps.south} tilesets={tilesets} side="south" sx={{ left: 0, top: centerHeight + NEIGHBOR_PREVIEW_GAP, width: centerWidth, height: previewSizePx }} onSelectMap={onSelectMap} />
            ) : null}
            {NEIGHBOR_CORNERS.map((corner) => {
              const map = neighborMaps[corner]
              if (!map) return null
              // Set by the edge at the open map, so that a neighbor smaller than the preview stays next to it.
              const place = {
                [corner.includes('west') ? 'right' : 'left']: centerWidth + NEIGHBOR_PREVIEW_GAP,
                [corner.includes('north') ? 'bottom' : 'top']: centerHeight + NEIGHBOR_PREVIEW_GAP,
                width: Math.min(map.width, NEIGHBOR_PREVIEW_TILES) * MAP_CELL_SIZE,
                height: Math.min(map.height, NEIGHBOR_PREVIEW_TILES) * MAP_CELL_SIZE,
              }
              return <NeighborMapPreview key={corner} map={map} tilesets={tilesets} side={corner} sx={place} onSelectMap={onSelectMap} />
            })}

            <MapCursor map={activeMap} onUseCell={onUseCell} onOpenCellMenu={onOpenCellMenu}>
              <MapCellGrid
                {...cellInputs}
                activeMap={activeMap}
                normalizedArea={selectedArea ? normalizeSelectedArea(selectedArea) : null}
                onMapLeave={onMapLeave}
              />
              {overlay}
            </MapCursor>
          </Box>
        </Box>
      </Box>
    </Box>
  )
}

function Loading({ text }: { text: string }) {
  return <Typography role="status" sx={{ fontSize: 14, color: 'text.secondary' }}>{text}</Typography>
}

function LoadError({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return (
    <Box role="alert">
      <Typography sx={titleSx}>{title}</Typography>
      <Typography sx={{ ...textSx, mb: 2 }}>{text}</Typography>
      <Button variant="contained" onClick={onRetry} sx={dialogPrimaryButtonSx}>Try again</Button>
    </Box>
  )
}
