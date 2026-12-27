import { useEffect, useRef, useState } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material'
import { drawMapThumbnail } from '../groups/drawMapThumbnail'
import { warpDestination, type WarpDestination } from '../model/warp'
import type { EventActivation } from '../model/eventActivation'
import type { GameMap, MapGroup, Tileset } from '../model/types'

type Props = {
  sourceId: number
  mapGroups: MapGroup[]
  maps: GameMap[]
  tilesets: Tileset[]
  value: unknown
  bidirectional: boolean
  returnActivation: EventActivation
  /** Null clears the destination, and with it the return route. */
  onChange: (destination: WarpDestination | null, bidirectional: boolean) => void
}

export function WarpPicker(props: Props) {
  const [open, setOpen] = useState(false)
  const target = warpDestination(props.value)
  return <>
    <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
      Destination: {target
        ? `${props.maps.find(map => map.id === target.mapId)?.name ?? 'Missing map'} · col ${target.x}, row ${target.y}`
        : 'Not set'}
    </Typography>
    {target && props.bidirectional && <Typography variant="caption" color="text.secondary">
      Bidirectional: return {props.returnActivation === 'on_enter' ? 'by entering the arrival tile' : 'with the action key at the arrival tile'}.
    </Typography>}
    <Button size="small" onClick={() => setOpen(true)}>Edit destination</Button>
    {open && <DestinationDialog {...props} onClose={() => setOpen(false)} />}
  </>
}

const scale = 32

function DestinationDialog({ maps, mapGroups, sourceId, tilesets, value, bidirectional, onChange, onClose }: Props & { onClose: () => void }) {
  const initial = warpDestination(value)
  const [mapId, setMapId] = useState(maps.find(option => option.id === initial?.mapId)?.id ?? sourceId)
  const [target, setTarget] = useState(initial?.mapId === mapId ? initial : null)
  const [clearing, setClearing] = useState(false)
  const [returns, setReturns] = useState(bidirectional)
  const map = maps.find(candidate => candidate.id === mapId)
  const groupId = map?.mapGroupId ?? null
  const groups = [...new Set(maps.map(option => option.mapGroupId))]
  function selectMap(id: number) {
    setMapId(id)
    setTarget(null)
    setClearing(false)
  }

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!map || !canvas) return
    const drawing = new AbortController()
    void drawMapThumbnail(canvas, map.layers, tilesets, scale, drawing.signal)
    return () => drawing.abort()
  }, [canvas, map, tilesets])

  return <Dialog open fullWidth maxWidth="md" onClose={onClose}
    slotProps={{ transition: { onEntered: () => marker.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) } }}>
    <DialogTitle>Edit destination</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', gap: 1.5, py: 1.5 }}>
        <TextField select fullWidth size="small" label="Map group" value={groupId ?? 'ungrouped'}
          onChange={event => {
            const id = event.target.value === 'ungrouped' ? null : Number(event.target.value)
            const first = maps.find(option => option.mapGroupId === id)
            if (first) selectMap(first.id)
          }}>
          {groups.map(id => <MenuItem key={id ?? 'ungrouped'} value={id ?? 'ungrouped'}>
            {id === null ? 'Ungrouped' : mapGroups.find(group => group.id === id)?.name ?? `Group #${id}`}
          </MenuItem>)}
        </TextField>
        <TextField select fullWidth size="small" label="Destination map" value={map?.id ?? ''}
          onChange={event => selectMap(Number(event.target.value))}>
          {maps.filter(option => option.mapGroupId === groupId).map(option =>
            <MenuItem key={option.id} value={option.id}>{option.name} (#{option.id})</MenuItem>)}
        </TextField>
      </Box>
      <Typography variant="caption" color="text.secondary">
        {clearing ? 'Destination will be cleared.' : target && map
          ? `Arrival: col ${target.x}, row ${target.y}` : 'Choose an arrival tile.'}
      </Typography>
      {map && <Box sx={{ overflow: 'auto', maxHeight: '55vh', mt: 1, borderRadius: '16px' }}>
        <Box sx={{ position: 'relative', width: map.width * scale, height: map.height * scale }}>
          <canvas ref={setCanvas} width={map.width * scale} height={map.height * scale}
            aria-label="Arrival tile" style={{ cursor: 'crosshair', display: 'block' }}
            onClick={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              const x = Math.floor((event.clientX - rect.left) / scale)
              const y = Math.floor((event.clientY - rect.top) / scale)
              if (x >= 0 && y >= 0 && x < map.width && y < map.height) {
                setTarget({ mapId: map.id, x, y })
                setClearing(false)
              }
            }} />
          <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none',
            backgroundImage: 'linear-gradient(#ffffff24 1px, transparent 1px), linear-gradient(90deg, #ffffff24 1px, transparent 1px)',
            backgroundSize: `${scale}px ${scale}px` }} />
          {target?.mapId === map.id && <Box ref={marker} role="img" aria-label="Selected arrival tile" sx={{ position: 'absolute', pointerEvents: 'none',
            left: target.x * scale, top: target.y * scale, width: scale, height: scale,
            boxShadow: 'inset 0 0 0 2px #4d9cff', bgcolor: 'rgba(77,156,255,0.3)' }} />}
        </Box>
      </Box>}
      <FormControlLabel
        control={<Switch size="small" checked={returns && !clearing} disabled={clearing} onChange={event => setReturns(event.target.checked)} />}
        label="Bidirectional"
        sx={{ mt: 1, '& .MuiFormControlLabel-label': { fontSize: 12, color: '#8f9baa' } }}
      />
    </DialogContent>
    <DialogActions>
      <Button sx={{ mr: 'auto' }} disabled={clearing || (!initial && !target)} onClick={() => {
        setTarget(null)
        setClearing(true)
      }}>Clear destination</Button>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="contained" disabled={!clearing && (!target || !map)} onClick={() => {
        onChange(target, returns)
        onClose()
      }}>Save destination</Button>
    </DialogActions>
  </Dialog>
}
