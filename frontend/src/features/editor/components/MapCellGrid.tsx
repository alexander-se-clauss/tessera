import { Box } from '@mui/material'
import { useCallback, useEffect, useState } from 'react'
import type { GameMap, SelectedCell } from '../model/types'
import { findObjectAtCell, type normalizeSelectedArea } from '../model/utils'
import { MapCell, type MapCellInputs } from './MapCell'

type MapCellGridProps = MapCellInputs & {
  activeMap: GameMap
  normalizedArea: ReturnType<typeof normalizeSelectedArea> | null
  wiredObjectIds: ReadonlySet<string>
  onMapLeave: () => void
}

/**
 * The cells of the map. Keeps the hovered cell to itself, because the mouse enters cells very often:
 * only this component and the affected cells render then. All other props of the cells must stay the same objects.
 */
export function MapCellGrid({ activeMap, normalizedArea, wiredObjectIds, onMapLeave, onCellHover, ...cellInputs }: MapCellGridProps) {
  const { activeTab, objectTypes } = cellInputs
  const [hoveredCell, setHoveredCell] = useState<SelectedCell | null>(null)

  useEffect(() => {
    setHoveredCell(null)
  }, [activeMap.id])

  const handleCellHover = useCallback((x: number, y: number) => {
    setHoveredCell({ x, y })
    onCellHover(x, y)
  }, [onCellHover, setHoveredCell])

  const backgroundOpacity = activeTab === 'background' ? 1 : 0.34
  const objectOpacity = activeTab === 'objects' ? 1 : activeTab === 'background' ? 0.62 : 0.28
  const hoveredObject = hoveredCell ? findObjectAtCell(activeMap.objects ?? [], objectTypes, hoveredCell.x, hoveredCell.y) : null

  return (
    <Box
      onMouseLeave={() => {
        setHoveredCell(null)
        onMapLeave()
      }}
      sx={{ position: 'absolute', left: 0, top: 0, display: 'inline-flex', flexDirection: 'column' }}
    >
      {Array.from({ length: activeMap.height }).map((_, y) => (
        <Box key={y} sx={{ display: 'flex' }}>
          {Array.from({ length: activeMap.width }).map((_, x) => (
            <MapCell
              key={x}
              {...cellInputs}
              onCellHover={handleCellHover}
              x={x}
              y={y}
              activeMap={activeMap}
              normalizedArea={normalizedArea}
              isHovered={hoveredCell?.x === x && hoveredCell.y === y}
              hoveredObjectId={hoveredObject?.x === x && hoveredObject.y === y ? hoveredObject.id : null}
              wiredObjectIds={wiredObjectIds}
              backgroundOpacity={backgroundOpacity}
              objectOpacity={objectOpacity}
            />
          ))}
        </Box>
      ))}
    </Box>
  )
}
