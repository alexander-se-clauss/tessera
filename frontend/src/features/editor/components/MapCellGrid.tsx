import { Box } from '@mui/material'
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { findLinkedObjectIds } from '../model/linkedObjects'
import { cellKey, coveredCells, indexObjects, indexTiles, solidObjectCells } from '../model/mapCells'
import type { EntryPoint, GameMap, MapEvent, MapObject, SelectedCell, SpawnPoint } from '../model/types'
import { findObjectAtCell, type normalizeSelectedArea } from '../model/utils'
import { MapCell, type MapCellSettings } from './MapCell'

export type MapCellInputs = MapCellSettings & {
  selectedCell: SelectedCell | null
  selectedObjectId: string | null
  events: MapEvent[]
  spawnPoint: SpawnPoint | null
  temporaryEntryPoint: EntryPoint | null
  onCellMouseDown: (x: number, y: number) => void
  onCellHover: (x: number, y: number) => void
  onCellMouseUp: (x: number, y: number) => void
}

type MapCellGridProps = MapCellInputs & {
  activeMap: GameMap
  normalizedArea: ReturnType<typeof normalizeSelectedArea> | null
  onMapLeave: () => void
}

const NO_OBJECTS: MapObject[] = []
const NO_CELLS: ReadonlySet<string> = new Set()

function cellOf(event: MouseEvent): SelectedCell | null {
  const cell = (event.target as Element).closest<HTMLElement>('[data-cx]')
  return cell ? { x: Number(cell.dataset.cx), y: Number(cell.dataset.cy) } : null
}

/**
 * The cells of the map. Looks up what each cell shows, so that only the changed cells render while painting.
 * Handles the mouse for all cells, because the callbacks change with every edit.
 * Keeps the hovered cell to itself, because the mouse enters cells very often.
 */
export function MapCellGrid({
  activeMap, normalizedArea, selectedCell, selectedObjectId, events, spawnPoint, temporaryEntryPoint,
  onCellMouseDown, onCellHover, onCellMouseUp, onMapLeave, ...settings
}: MapCellGridProps) {
  const { activeTab, objectTypes, tilesets } = settings
  const [hoveredCell, setHoveredCell] = useState<SelectedCell | null>(null)
  /** The cell under the mouse. Moving inside a cell must not enter it again. */
  const enteredCellRef = useRef<SelectedCell | null>(null)

  useEffect(() => {
    setHoveredCell(null)
  }, [activeMap.id])

  const objects = activeMap.objects ?? NO_OBJECTS
  const tiles = useMemo(() => indexTiles(activeMap.layers), [activeMap.layers])
  const objectsByCell = useMemo(() => indexObjects(objects), [objects])
  const covered = useMemo(() => coveredCells(objects, objectTypes), [objects, objectTypes])
  const solid = useMemo(
    () => (activeTab === 'collision' ? solidObjectCells(objects, objectTypes, tilesets) : NO_CELLS),
    [activeTab, objects, objectTypes, tilesets],
  )
  const eventCells = useMemo(() => new Set(events.map((event) => cellKey(event.x, event.y))), [events])
  const wiredObjectIds = useMemo(() => findLinkedObjectIds(objects, selectedObjectId), [objects, selectedObjectId])

  const backgroundOpacity = activeTab === 'background' ? 1 : 0.34
  const objectOpacity = activeTab === 'objects' ? 1 : activeTab === 'background' ? 0.62 : 0.28
  const hoveredObject = hoveredCell ? findObjectAtCell(objects, objectTypes, hoveredCell.x, hoveredCell.y) : null

  return (
    <Box
      onMouseDown={(event) => {
        // On macOS, Ctrl+click opens the context menu.
        if (event.button !== 0 || event.ctrlKey) return
        const cell = cellOf(event)
        if (cell) onCellMouseDown(cell.x, cell.y)
      }}
      onMouseOver={(event) => {
        const cell = cellOf(event)
        const entered = enteredCellRef.current
        if (!cell || (cell.x === entered?.x && cell.y === entered.y)) return
        enteredCellRef.current = cell
        setHoveredCell(cell)
        onCellHover(cell.x, cell.y)
      }}
      onMouseUp={(event) => {
        if (event.button !== 0) return
        const cell = cellOf(event)
        if (cell) onCellMouseUp(cell.x, cell.y)
      }}
      onMouseLeave={() => {
        enteredCellRef.current = null
        setHoveredCell(null)
        onMapLeave()
      }}
      sx={{ position: 'absolute', left: 0, top: 0, display: 'inline-flex', flexDirection: 'column' }}
    >
      {Array.from({ length: activeMap.height }).map((_, y) => (
        <Box key={y} sx={{ display: 'flex' }}>
          {Array.from({ length: activeMap.width }).map((_, x) => {
            const key = cellKey(x, y)
            const cellObjects = objectsByCell.get(key) ?? NO_OBJECTS
            return (
              <MapCell
                key={x}
                {...settings}
                x={x}
                y={y}
                background={tiles.background?.get(key) ?? null}
                object={tiles.object?.get(key) ?? null}
                foreground={tiles.foreground?.get(key) ?? null}
                collision={tiles.collision?.get(key) ?? null}
                objects={cellObjects}
                isCovered={covered.has(key)}
                hasSolidObject={solid.has(key)}
                hasEvent={eventCells.has(key)}
                isSelected={selectedCell?.x === x && selectedCell.y === y}
                isAreaSelected={normalizedArea !== null
                  && x >= normalizedArea.minX && x <= normalizedArea.maxX && y >= normalizedArea.minY && y <= normalizedArea.maxY}
                isSpawn={spawnPoint?.x === x && spawnPoint.y === y}
                isTempEntry={temporaryEntryPoint?.x === x && temporaryEntryPoint.y === y}
                isHovered={hoveredCell?.x === x && hoveredCell.y === y}
                selectedObjectId={cellObjects.some((object) => object.id === selectedObjectId) ? selectedObjectId : null}
                hoveredObjectId={hoveredObject?.x === x && hoveredObject.y === y ? hoveredObject.id : null}
                wiredObjectIds={cellObjects.length > 0 ? wiredObjectIds : NO_CELLS}
                backgroundOpacity={backgroundOpacity}
                objectOpacity={objectOpacity}
              />
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
