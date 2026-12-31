import { Box, Typography } from '@mui/material'
import GridOnIcon from '@mui/icons-material/GridOn'
import { editorTokens as tok } from '../../../app/theme'
import { gridBounds, gridCellSize, placedMapsOf } from '../model/mapGroups'
import type { GameMap, MapGroup, Tileset } from '../model/types'
import { GroupEditorCell } from './GroupEditorCell'
import { rectangleCanvasPatternSx } from '../theme/canvasPattern'

const CELL_GAP = 2

type GroupEditorCanvasProps = {
  group: MapGroup
  maps: GameMap[]
  tilesets: Tileset[]
  selectedCell: { col: number; row: number } | null
  moving?: boolean
  onSelectCell: (col: number, row: number) => void
}

export function GroupEditorCanvas({ group, maps, tilesets, selectedCell, moving, onSelectCell }: GroupEditorCanvasProps) {
  const placedMaps = placedMapsOf(group, maps)
  const { scale, width: cellW, height: cellH } = gridCellSize(placedMaps)
  const { minCol, maxCol, minRow, maxRow } = gridBounds(group, placedMaps)

  const mapByPos = new Map<string, GameMap>()
  for (const m of placedMaps) {
    mapByPos.set(`${m.gridCol},${m.gridRow}`, m)
  }

  const cols: number[] = []
  for (let c = minCol; c <= maxCol; c++) cols.push(c)
  const rows: number[] = []
  for (let r = minRow; r <= maxRow; r++) rows.push(r)

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
        borderRadius: 0,
        borderRight: `1px solid ${tok.border.colorMid}`,
        background: tok.surface.canvas,
      }}
    >
      <Box
        sx={{
          px: 1.5,
          py: 0.75,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          borderBottom: `1px solid ${tok.border.colorMid}`,
          background: tok.surface.canvas,
          flexShrink: 0,
        }}
      >
        <GridOnIcon sx={{ fontSize: 13, color: tok.text.accent }} />
        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#9aa6b5', letterSpacing: '0.08em', textTransform: 'uppercase', flex: 1 }}>
          {group.name}
        </Typography>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', ...rectangleCanvasPatternSx }}>
        <Box sx={{ margin: 'auto', p: 4, flexShrink: 0 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(${cols.length}, ${cellW}px)`,
            gridTemplateRows: `repeat(${rows.length}, ${cellH}px)`,
            gap: `${CELL_GAP}px`,
          }}
        >
          {rows.map((row) =>
            cols.map((col) => {
              const map = mapByPos.get(`${col},${row}`) ?? null
              const isSelected = selectedCell?.col === col && selectedCell?.row === row
              if (map) {
                return (
                  <GroupEditorCell
                    key={`${col},${row}`}
                    map={map}
                    tilesets={tilesets}
                    scale={scale}
                    disabled={moving}
                    selected={isSelected}
                    cellW={cellW}
                    cellH={cellH}
                    onClick={() => onSelectCell(col, row)}
                  />
                )
              }
              return (
                <Box
                  component="button"
                  type="button"
                  key={`${col},${row}`}
                  onClick={() => onSelectCell(col, row)}
                  sx={{
                    width: cellW,
                    height: cellH,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.5,
                    px: 1,
                    borderRadius: '2px',
                    cursor: 'pointer',
                    border: isSelected
                      ? `2px solid ${tok.text.accent}`
                      : '1px dashed rgba(255,255,255,0.08)',
                    background: isSelected
                      ? 'rgba(77,156,255,0.14)'
                      : 'rgba(255,255,255,0.015)',
                    transition: 'background 0.1s, border-color 0.1s',
                    '&:hover': {
                      background: isSelected
                        ? 'rgba(77,156,255,0.18)'
                        : 'rgba(255,255,255,0.04)',
                    },
                  }}
                >
                  <Typography sx={{ fontSize: 10, color: 'rgba(220,230,245,0.18)', textAlign: 'center', userSelect: 'none' }}>
                    {col},{row}
                  </Typography>
                </Box>
              )
            })
          )}
        </Box>
        </Box>
      </Box>
    </Box>
  )
}
