import { Box, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Switch, TextField, Typography } from '@mui/material'
import { useEffect, useRef } from 'react'
import type { DoorPersistence, DoorSpriteRef, DoorTrigger, ObjectInstanceProperties, ObjectType, Tileset } from '../../model/types'
import { normalizeDoorStates, normalizeDoorTrigger, tileIndicesForTileset } from './doorProperties'
import { GAMEPLAY_ITEM_OPTIONS } from './gameplayItems'
import { ctrlSx, sectionLabelSx } from './objectInspectorStyles'

type LegacyDoorControlsProps = {
  draft: ObjectInstanceProperties
  objectType: ObjectType
  tilesets: Tileset[]
  /** Receives the complete next draft. */
  onChange: (next: ObjectInstanceProperties) => void
}

/** Settings of objects with the interaction "Door (legacy)". */
export function LegacyDoorControls({ draft, objectType, tilesets, onChange }: LegacyDoorControlsProps) {
  const objectTileset = tilesets.find((tileset) => tileset.id === objectType.tilesetId) ?? null
  const doorStates = normalizeDoorStates(draft, objectType)
  const doorTrigger = normalizeDoorTrigger(draft.trigger)
  const doorPersistence = draft.persistence ?? 'one_shot'
  const tileOptions = objectTileset ? tileIndicesForTileset(objectTileset) : [objectType.config.visual.tileIndex]

  return (
    <>
      <DoorSpriteControl
        label="Closed sprite"
        value={doorStates.closed.sprite}
        tileset={objectTileset}
        tileOptions={tileOptions}
        onChange={(sprite) => updateDoorState(sprite)}
      />

      <FormControl size="small" fullWidth sx={ctrlSx}>
        <InputLabel>Trigger</InputLabel>
        <Select label="Trigger" value={doorTrigger.type} onChange={(event) => setDoorTriggerType(event.target.value as DoorTrigger['type'])}>
          <MenuItem value="key">Key</MenuItem>
          <MenuItem value="signal">Signal</MenuItem>
        </Select>
      </FormControl>

      {doorTrigger.type === 'key' ? (
        <>
          <FormControl size="small" fullWidth sx={ctrlSx}>
            <InputLabel>Required item</InputLabel>
            <Select label="Required item" value={doorTrigger.requiredItem} onChange={(event) => updateDoorTrigger({ requiredItem: event.target.value })}>
              {GAMEPLAY_ITEM_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControlLabel
            control={<Switch size="small" checked={doorTrigger.consume} onChange={(event) => updateDoorTrigger({ consume: event.target.checked })} />}
            label="Consume"
            sx={{
              minHeight: 40,
              mx: 0,
              color: '#8f9baa',
              '& .MuiFormControlLabel-label': { fontSize: 12 },
            }}
          />
        </>
      ) : (
        <TextField
          size="small"
          label="Signal"
          sx={ctrlSx}
          value={doorTrigger.signalId}
          disabled
          helperText="Signal triggers coming soon"
          onChange={() => {}}
        />
      )}

      <Box>
        <Typography sx={sectionLabelSx}>Persistence</Typography>
        <PersistenceToggle
          value={doorPersistence}
          disableHeld={doorTrigger.type === 'key'}
          onChange={(persistence) => onChange({ ...draft, persistence })}
        />
      </Box>
    </>
  )

  function updateDoorState(sprite: DoorSpriteRef) {
    const nextStates = normalizeDoorStates(draft, objectType)
    onChange({
      ...draft,
      states: { ...nextStates, closed: { ...nextStates.closed, sprite } },
    })
  }

  function setDoorTriggerType(type: DoorTrigger['type']) {
    onChange({
      ...draft,
      trigger: type === 'key'
        ? { type: 'key', requiredItem: 'small_key', consume: true }
        : { type: 'signal', signalId: '' },
      persistence: type === 'key' ? 'one_shot' : draft.persistence ?? 'one_shot',
    })
  }

  function updateDoorTrigger(updates: Record<string, unknown>) {
    onChange({ ...draft, trigger: { ...normalizeDoorTrigger(draft.trigger), ...updates } as DoorTrigger })
  }
}

function PersistenceToggle({
  value,
  disableHeld,
  onChange,
}: {
  value: DoorPersistence
  disableHeld: boolean
  onChange: (value: DoorPersistence) => void
}) {
  return (
    <Box sx={{ display: 'flex', bgcolor: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.09)', borderRadius: '6px', p: '3px', gap: '3px' }}>
      {(['one_shot', 'held'] as const).map((option) => {
        const active = value === option
        const disabled = option === 'held' && disableHeld
        return (
          <Box
            key={option}
            component="button"
            disabled={disabled}
            onClick={() => {
              if (!disabled) onChange(option)
            }}
            sx={{
              flex: 1,
              py: 0.75,
              borderRadius: '4px',
              fontSize: 12,
              fontWeight: 500,
              lineHeight: 1.4,
              cursor: disabled ? 'not-allowed' : 'pointer',
              border: 'none',
              outline: 'none',
              userSelect: 'none',
              color: disabled ? '#4d5866' : active ? '#d6dee8' : '#667383',
              bgcolor: active ? '#1d2b3a' : 'transparent',
              '&:hover': disabled || active ? {} : { color: '#9aa6b5', bgcolor: 'rgba(255,255,255,0.04)' },
            }}
          >
            {option === 'one_shot' ? 'One shot' : 'Held'}
          </Box>
        )
      })}
    </Box>
  )
}

function DoorSpriteControl({
  label,
  value,
  tileset,
  tileOptions,
  onChange,
}: {
  label: string
  value: DoorSpriteRef
  tileset: Tileset | null
  tileOptions: number[]
  onChange: (sprite: DoorSpriteRef) => void
}) {
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      <DoorSpritePreview sprite={value} tileset={tileset} />
      <FormControl size="small" fullWidth sx={ctrlSx}>
        <InputLabel>{label}</InputLabel>
        <Select
          label={label}
          value={value.tileIndex}
          onChange={(event) => onChange({ tilesetId: tileset?.id ?? value.tilesetId ?? null, tileIndex: Number(event.target.value) })}
        >
          {tileOptions.map((tileIndex) => (
            <MenuItem key={tileIndex} value={tileIndex}>Tile {tileIndex}</MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
  )
}

function DoorSpritePreview({ sprite, tileset }: { sprite: DoorSpriteRef; tileset: Tileset | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tile = tileset?.tiles.find((candidate) => candidate.index === sprite.tileIndex)
  const composedColumns = tileset ? Math.max(1, tileset.columns) : 1
  const composedCol = sprite.tileIndex % composedColumns
  const composedRow = Math.floor(sprite.tileIndex / composedColumns)
  const hasComposedTile = Boolean(tileset?.tileMap?.[`${composedCol},${composedRow}`])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !tileset || !hasComposedTile || tile) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const image = new Image()
    image.onload = () => {
      ctx.clearRect(0, 0, 32, 32)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(
        image,
        composedCol * tileset.tileWidth,
        composedRow * tileset.tileHeight,
        tileset.tileWidth,
        tileset.tileHeight,
        0,
        0,
        32,
        32,
      )
    }
    image.src = tileset.imageUrl
  }, [composedCol, composedRow, hasComposedTile, tile, tileset])

  return (
    <Box
      sx={{
        width: 40,
        height: 40,
        borderRadius: '6px',
        bgcolor: 'rgba(255,255,255,0.035)',
        border: '1px solid rgba(255,255,255,0.08)',
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      {tile ? (
        <Box component="img" src={tile.imageUrl} alt="" sx={{ width: 32, height: 32, display: 'block', imageRendering: 'pixelated' }} />
      ) : hasComposedTile ? (
        <Box component="canvas" ref={canvasRef} width={32} height={32} sx={{ width: 32, height: 32, display: 'block', imageRendering: 'pixelated' }} />
      ) : (
        <Typography sx={{ fontSize: 10, color: '#667383' }}>?</Typography>
      )}
    </Box>
  )
}
