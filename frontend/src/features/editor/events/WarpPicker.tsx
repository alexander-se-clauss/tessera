import { useEffect, useRef, useState } from 'react'
import { Box, MenuItem, TextField, Typography } from '@mui/material'
import { drawMapThumbnail } from '../groups/drawMapThumbnail'
import { warpDestination, type WarpDestination } from '../model/warp'
import type { GameMap, Tileset } from '../model/types'

type Props = {
  maps: GameMap[]
  tilesets: Tileset[]
  value: unknown
  onChange: (destination: WarpDestination | null) => void
}

export function WarpPicker({ maps, tilesets, value, onChange }: Props) {
  const target = warpDestination(value)
  const [selected, setSelected] = useState<number | null>(null)
  const map = maps.find(candidate => candidate.id === (selected ?? target?.mapId))
  const canvas = useRef<HTMLCanvasElement>(null)
  const scale = 16
  useEffect(() => {
    if (!map || !canvas.current) return
    const drawing = new AbortController()
    void drawMapThumbnail(canvas.current, map.layers, tilesets, scale, drawing.signal)
    return () => drawing.abort()
  }, [map, tilesets])

  return <>
    <TextField select size="small" label="Destination map" value={map?.id ?? ''}
      onChange={event => {
        const id = Number(event.target.value)
        setSelected(id)
        if (!id) onChange(null)
      }}>
      <MenuItem value={0}>Clear destination</MenuItem>
      {maps.map(option => <MenuItem key={option.id} value={option.id}>{option.name} (#{option.id})</MenuItem>)}
    </TextField>
    {map && <>
      <Typography variant="caption" color="text.secondary">Choose an arrival tile to save the destination.</Typography>
      <Box sx={{ overflow: 'auto', maxHeight: 224, borderRadius: '10px' }}>
        <Box sx={{ position: 'relative', width: map.width * scale, height: map.height * scale }}>
          <canvas ref={canvas} width={map.width * scale} height={map.height * scale}
            aria-label="Arrival tile" style={{ cursor: 'crosshair', display: 'block' }}
            onClick={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              const x = Math.floor((event.clientX - rect.left) / scale)
              const y = Math.floor((event.clientY - rect.top) / scale)
              if (x >= 0 && y >= 0 && x < map.width && y < map.height) onChange({ mapId: map.id, x, y })
            }} />
          <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none',
            backgroundImage: 'linear-gradient(#ffffff24 1px, transparent 1px), linear-gradient(90deg, #ffffff24 1px, transparent 1px)',
            backgroundSize: `${scale}px ${scale}px` }} />
          {target?.mapId === map.id && <Box sx={{ position: 'absolute', pointerEvents: 'none',
            left: target.x * scale, top: target.y * scale, width: scale, height: scale,
            boxShadow: 'inset 0 0 0 2px #4d9cff', bgcolor: 'rgba(77,156,255,0.3)' }} />}
        </Box>
      </Box>
    </>}
    {target && <Typography variant="caption">
      {maps.find(option => option.id === target.mapId)?.name ?? 'Missing map'} · col {target.x}, row {target.y}
    </Typography>}
  </>
}
