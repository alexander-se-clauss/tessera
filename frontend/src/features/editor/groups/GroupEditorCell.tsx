import { useEffect, useRef } from 'react'
import { Box, Typography } from '@mui/material'
import type { GameMap, Tileset } from '../model/types'
import { drawMapThumbnail } from './drawMapThumbnail'

type GroupEditorCellProps = {
  map: GameMap
  tilesets: Tileset[]
  scale: number
  disabled?: boolean
  selected: boolean
  cellW: number
  cellH: number
  onClick: () => void
}

export function GroupEditorCell({ map, tilesets, scale, disabled, selected, cellW, cellH, onClick }: GroupEditorCellProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // canvas intrinsic size = map's own pixel size
  const canvasW = Math.round(map.width * scale)
  const canvasH = Math.round(map.height * scale)

  useEffect(() => {
    if (!canvasRef.current) return
    const drawing = new AbortController()
    void drawMapThumbnail(canvasRef.current, map.layers, tilesets, scale, drawing.signal)
    return () => drawing.abort()
  }, [map.layers, map.width, map.height, tilesets, scale, canvasW, canvasH])

  return (
    <Box
      component="button"
      type="button"
      disabled={disabled}
      onClick={onClick}
      sx={{
        width: cellW,
        height: cellH,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        borderRadius: '2px',
        p: 0,
        cursor: disabled ? 'default' : 'pointer',
        border: selected ? '2px solid #4d9cff' : '1px solid rgba(255,255,255,0.10)',
        background: selected ? 'rgba(77,156,255,0.12)' : '#0b1016',
        overflow: 'hidden',
        transition: 'border-color 0.1s',
        '&:hover': {
          borderColor: selected ? '#4d9cff' : 'rgba(77,156,255,0.45)',
        },
      }}
    >
      <canvas
        ref={canvasRef}
        width={canvasW}
        height={canvasH}
        style={{ display: 'block', imageRendering: 'pixelated' }}
      />
      {/* Name overlay */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)',
          px: '5px',
          pb: '3px',
          pt: '12px',
          pointerEvents: 'none',
        }}
      >
        <Typography
          sx={{
            fontSize: 9,
            color: '#e6edf3',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.2,
          }}
        >
          {map.name}
        </Typography>
      </Box>
    </Box>
  )
}
