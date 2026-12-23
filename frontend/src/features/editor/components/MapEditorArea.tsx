import { Box, Button, Typography } from '@mui/material'
import type { GameMap, SelectedArea } from '../model/types'
import { normalizeSelectedArea } from '../model/utils'
import { findLinkedObjectIds } from '../model/linkedObjects'
import { findNeighborMaps } from '../model/mapNeighbors'
import type { MapLoadState } from '../hooks/useMapAutosave'
import { dialogPrimaryButtonSx } from './dialogButtonStyles'
import type { MapCellInputs } from './MapCell'
import { MapCellGrid } from './MapCellGrid'
import { NeighborMapPreview, NEIGHBOR_PREVIEW_TILES } from './NeighborMapPreview'
import { MAP_CELL_DISPLAY_SIZE as MAP_CELL_SIZE } from '../model/mapConstants'
import { rectangleCanvasPatternSx } from '../theme/canvasPattern'

const NEIGHBOR_PREVIEW_GAP = 16
const titleSx = { fontSize: 14, fontWeight: 600, color: 'text.primary', mb: 0.75 }

type MapEditorAreaProps = MapCellInputs & {
  activeMap: GameMap | null
  /** Why there is no `activeMap` although one is selected. */
  loadState: MapLoadState | null
  onRetryLoad: () => void
  maps: GameMap[]
  selectedArea: SelectedArea | null
  onCellContextMenu: (mouseX: number, mouseY: number, cellX: number, cellY: number) => void
  onMapLeave: () => void
  onSelectMap?: (mapId: number) => void
}

export function MapEditorArea({
  activeMap, loadState, onRetryLoad, maps, selectedArea, onCellContextMenu, onMapLeave, onSelectMap, ...cellInputs
}: MapEditorAreaProps) {
  const { tilesets, selectedObjectId } = cellInputs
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
        {loadState === 'loading' ? (
          <Typography role="status" sx={{ fontSize: 14, color: 'text.secondary' }}>Loading map…</Typography>
        ) : loadState === 'failed' ? (
          <Box role="alert">
            <Typography sx={titleSx}>Could not load the map</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 2 }}>
              Check your connection and try again, or select another map.
            </Typography>
            <Button variant="contained" onClick={onRetryLoad} sx={dialogPrimaryButtonSx}>Try again</Button>
          </Box>
        ) : (
          <Box>
            <Typography sx={titleSx}>Select or create a map</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              The editor canvas will appear here once a map is loaded.
            </Typography>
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
        <Box sx={{ flex: 1, display: 'grid', placeItems: 'center', p: 3, minWidth: 'max-content', minHeight: 'max-content' }}>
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

            <MapCellGrid
              {...cellInputs}
              activeMap={activeMap}
              normalizedArea={selectedArea ? normalizeSelectedArea(selectedArea) : null}
              wiredObjectIds={findLinkedObjectIds(activeMap.objects ?? [], selectedObjectId)}
              onMapLeave={onMapLeave}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
