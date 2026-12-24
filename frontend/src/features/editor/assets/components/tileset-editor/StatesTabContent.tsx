import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import {
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useCallback, useEffect } from 'react'
import type { ExtractedTile } from '../../../model/types'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { GroupDraft, ObjectStateDraftDef, ObjectStateTransitionDraft, TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'
import { inspectorSelectSx, stateCollisionSelectSx, stateInlineFieldSx, stateOffsetFieldSx } from './tilesetEditorStyles'

const EMPTY_STATE_TILE_INDEX = -1

export function StatesTabContent({
  activeGroup,
  selectedTile,
  defaultCollision,
  objectKind,
  allTiles,
  tileWidth,
  tileHeight,
  sourceImageUrl,
  onUpdateGroupMeta,
  stateSpritePickerIdx,
  onStartStateSpritePick,
}: {
  activeGroup: GroupDraft
  selectedTile: ExtractedTile | null
  defaultCollision: 'solid' | 'passable'
  objectKind: 'object' | 'door'
  allTiles: ExtractedTile[]
  tileWidth: number
  tileHeight: number
  sourceImageUrl?: string
  onUpdateGroupMeta: (groupId: string, key: string, value: unknown) => void
  stateSpritePickerIdx: number | null
  onStartStateSpritePick: (stateIdx: number) => void
}) {
  const isStateful = Boolean(activeGroup.metadata.isStateful)
  const stateDefs = (activeGroup.metadata.stateDefs ?? []) as ObjectStateDraftDef[]
  const stateTransitions = (activeGroup.metadata.stateTransitions ?? []) as ObjectStateTransitionDraft[]
  const defaultStateName = objectKind === 'door' ? 'Closed' : 'Default'

  const createDefaultState = useCallback((): ObjectStateDraftDef | null => {
    if (!selectedTile) return null
    return {
      id: `state-${Date.now().toString(36)}`,
      name: defaultStateName,
      sprite: { tileIndex: selectedTile.index, x: 0, y: 0 },
      collision: defaultCollision,
    }
  }, [defaultCollision, defaultStateName, selectedTile])

  useEffect(() => {
    if (!isStateful || stateDefs.length > 0) return
    const initialState = createDefaultState()
    if (!initialState) return
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', [initialState])
  }, [activeGroup.id, createDefaultState, isStateful, onUpdateGroupMeta, stateDefs.length])

  const addState = () => {
    const newState: ObjectStateDraftDef = {
      id: `state-${Date.now().toString(36)}`,
      name: `State ${stateDefs.length + 1}`,
      sprite: { tileIndex: EMPTY_STATE_TILE_INDEX, x: 0, y: 0 },
      collision: 'solid',
    }
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', [...stateDefs, newState])
  }

  const updateState = (index: number, updates: Partial<ObjectStateDraftDef>) => {
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', stateDefs.map((s, i) => i === index ? { ...s, ...updates } : s))
  }

  const updateStateSprite = (index: number, updates: Partial<ObjectStateDraftDef['sprite']>) => {
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', stateDefs.map((s, i) => i === index ? { ...s, sprite: { ...s.sprite, ...updates } } : s))
  }

  const removeState = (index: number) => {
    if (stateDefs.length <= 1) return
    const removedId = stateDefs[index].id
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', stateDefs.filter((_, i) => i !== index))
    onUpdateGroupMeta(activeGroup.id, 'stateTransitions', stateTransitions.filter(t => t.fromStateId !== removedId && t.toStateId !== removedId))
  }

  const addTransition = () => {
    if (stateDefs.length < 2) return
    const newTransition: ObjectStateTransitionDraft = {
      id: `tr-${Date.now().toString(36)}`,
      fromStateId: stateDefs[0].id,
      toStateId: stateDefs[1].id,
      condition: 'on_interact',
    }
    onUpdateGroupMeta(activeGroup.id, 'stateTransitions', [...stateTransitions, newTransition])
  }

  const updateTransition = (index: number, updates: Partial<ObjectStateTransitionDraft>) => {
    onUpdateGroupMeta(activeGroup.id, 'stateTransitions', stateTransitions.map((t, i) => i === index ? { ...t, ...updates } : t))
  }

  const removeTransition = (index: number) => {
    onUpdateGroupMeta(activeGroup.id, 'stateTransitions', stateTransitions.filter((_, i) => i !== index))
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={isStateful}
            onChange={(e) => {
              const enabled = e.target.checked
              onUpdateGroupMeta(activeGroup.id, 'isStateful', enabled)
              if (!enabled || stateDefs.length > 0) return
              const initialState = createDefaultState()
              if (initialState) onUpdateGroupMeta(activeGroup.id, 'stateDefs', [initialState])
            }}
            sx={{ p: 0.5, color: 'rgba(220,230,245,0.36)', '&.Mui-checked': { color: '#5d9eff' } }}
          />
        }
        label={<Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.72)' }}>Stateful object</Typography>}
        sx={{ mx: 0, gap: 0.25 }}
      />

      {isStateful && (
        <>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography sx={{ fontSize: 10, fontWeight: 600, color: 'rgba(220,230,245,0.48)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>States</Typography>
              <Button size="small" startIcon={<AddIcon sx={{ fontSize: '12px !important' }} />} onClick={addState} sx={{ fontSize: 11, py: 0.25, px: 0.75, minWidth: 0, color: '#5d9eff', lineHeight: 1.4 }}>
                Add
              </Button>
            </Box>
            {stateDefs.length === 0 && (
              <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>No states defined.</Typography>
            )}
            {stateDefs.map((state, idx) => {
              const spriteTile = state.sprite.tileIndex >= 0 ? allTiles.find((t) => t.index === state.sprite.tileIndex) ?? null : null
              const isPicking = stateSpritePickerIdx === idx
              const isDefault = idx === 0
              return (
                <Box key={state.id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, py: 0.85, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <Typography sx={{ fontSize: 10, fontWeight: 650, color: isDefault ? '#5d9eff' : 'rgba(220,230,245,0.42)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                    {isDefault ? 'Default state' : `State ${idx + 1}`}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.9, alignItems: 'center', minWidth: 0, flexWrap: 'wrap' }}>
                    <StateTileSlot
                      tile={spriteTile}
                      override={spriteTile ? tileOverridesOf(activeGroup)[String(spriteTile.id)] : undefined}
                      tileWidth={tileWidth}
                      tileHeight={tileHeight}
                      sourceImageUrl={sourceImageUrl}
                      offsetX={Number(state.sprite.x ?? 0)}
                      offsetY={Number(state.sprite.y ?? 0)}
                      isPicking={isPicking}
                      onClick={() => onStartStateSpritePick(idx)}
                    />
                    <TextField
                      placeholder="State name"
                      variant="standard"
                      size="small"
                      value={state.name}
                      onChange={(e) => updateState(idx, { name: e.target.value })}
                      sx={{ ...stateInlineFieldSx, flex: '1 1 124px', minWidth: 124 }}
                    />
                    <FormControl variant="standard" size="small" sx={{ flex: '1 0 140px', minWidth: 140 }}>
                      <InputLabel>Collision</InputLabel>
                      <Select
                        value={state.collision}
                        onChange={(e) => updateState(idx, { collision: e.target.value as 'solid' | 'passable' })}
                        sx={stateCollisionSelectSx}
                      >
                        <MenuItem value="solid">Solid</MenuItem>
                        <MenuItem value="passable">Passable</MenuItem>
                      </Select>
                    </FormControl>
                    <TextField
                      label="X"
                      variant="standard"
                      size="small"
                      type="number"
                      value={Number(state.sprite.x ?? 0)}
                      onChange={(e) => updateStateSprite(idx, { x: Number(e.target.value) || 0 })}
                      sx={stateOffsetFieldSx}
                    />
                    <TextField
                      label="Y"
                      variant="standard"
                      size="small"
                      type="number"
                      value={Number(state.sprite.y ?? 0)}
                      onChange={(e) => updateStateSprite(idx, { y: Number(e.target.value) || 0 })}
                      sx={stateOffsetFieldSx}
                    />
                    {isDefault ? (
                      <Tooltip title="Default state is locked">
                        <Box sx={{ width: 32, height: 32, display: 'grid', placeItems: 'center', color: 'rgba(93,158,255,0.72)', flex: '0 0 32px' }}>
                          <LockOutlinedIcon sx={{ fontSize: 15 }} />
                        </Box>
                      </Tooltip>
                    ) : (
                      <Tooltip title="Delete state">
                        <IconButton size="small" onClick={() => removeState(idx)} sx={{ p: 0, color: '#ff7b72', width: 32, height: 32, alignSelf: 'center', flex: '0 0 32px' }}>
                          <CloseIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </Box>
              )
            })}
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography sx={{ fontSize: 10, fontWeight: 600, color: 'rgba(220,230,245,0.48)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Transitions</Typography>
              <Button size="small" startIcon={<AddIcon sx={{ fontSize: '12px !important' }} />} onClick={addTransition} disabled={stateDefs.length < 2} sx={{ fontSize: 11, py: 0.25, px: 0.75, minWidth: 0, color: '#5d9eff', lineHeight: 1.4 }}>
                Add
              </Button>
            </Box>
            {stateTransitions.length === 0 && (
              <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>No transitions defined.</Typography>
            )}
            {stateTransitions.map((tr, idx) => (
              <Box key={tr.id} sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 0.8, py: 0.85, pr: 4, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <IconButton size="small" onClick={() => removeTransition(idx)} sx={{ position: 'absolute', top: 8, right: 0, p: 0, color: '#ff7b72', width: 28, height: 28 }}>
                  <CloseIcon sx={{ fontSize: 14 }} />
                </IconButton>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 1, alignItems: 'end' }}>
                  <FormControl variant="standard" size="small" fullWidth>
                    <InputLabel>From</InputLabel>
                    <Select value={tr.fromStateId} onChange={(e) => updateTransition(idx, { fromStateId: e.target.value })} sx={inspectorSelectSx}>
                      {stateDefs.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <FormControl variant="standard" size="small" fullWidth>
                    <InputLabel>To</InputLabel>
                    <Select value={tr.toStateId} onChange={(e) => updateTransition(idx, { toStateId: e.target.value })} sx={inspectorSelectSx}>
                      {stateDefs.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Box>
                <FormControl variant="standard" size="small" fullWidth>
                  <InputLabel>Condition</InputLabel>
                  <Select value={tr.condition} onChange={(e) => updateTransition(idx, { condition: e.target.value as ObjectStateTransitionDraft['condition'] })} sx={inspectorSelectSx}>
                    <MenuItem value="on_interact">On Interact</MenuItem>
                    <MenuItem value="on_touched">On Touched</MenuItem>
                    <MenuItem value="on_pushed">On Pushed</MenuItem>
                    <MenuItem value="on_trigger">On Trigger</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            ))}
          </Box>
        </>
      )}
    </Box>
  )
}

function StateTileSlot({
  tile,
  tileWidth,
  tileHeight,
  sourceImageUrl,
  offsetX,
  offsetY,
  isPicking,
  onClick,
  override,
}: {
  tile: ExtractedTile | null
  tileWidth: number
  tileHeight: number
  sourceImageUrl?: string
  offsetX: number
  offsetY: number
  isPicking: boolean
  onClick: () => void
  override?: TileOverride
}) {
  return (
    <Tooltip title={isPicking ? 'Click a tile on the canvas' : tile ? 'Replace tile' : 'Assign tile'}>
      <Box
        onClick={onClick}
        sx={{
          flex: '0 0 48px',
          width: 48,
          height: 48,
          display: 'grid',
          placeItems: 'center',
          p: 0.55,
          border: isPicking ? '1px solid rgba(55,138,221,0.72)' : tile ? '1px solid rgba(255,255,255,0.08)' : '1px dashed rgba(255,255,255,0.18)',
          borderRadius: 1,
          bgcolor: isPicking ? 'rgba(55,138,221,0.10)' : tile ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.018)',
          boxShadow: isPicking ? '0 0 0 2px rgba(55,138,221,0.08)' : 'none',
          cursor: 'pointer',
          '&:hover': {
            borderColor: isPicking ? 'rgba(55,138,221,0.86)' : 'rgba(93,158,255,0.50)',
            bgcolor: isPicking ? 'rgba(55,138,221,0.14)' : 'rgba(255,255,255,0.055)',
          },
        }}
      >
        {tile ? (
          <TilePreviewImage
            tile={tile}
            tileWidth={tileWidth}
            tileHeight={tileHeight}
            size={34}
            sourceImageUrl={sourceImageUrl}
            sourceOffsetX={offsetX}
            sourceOffsetY={offsetY}
            blockedColors={override?.blockedColors}
            deletedPixels={override?.deletedPixels}
            sx={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: '4px', bgcolor: '#0d0d0d' }}
          />
        ) : (
          <AddIcon sx={{ fontSize: 18, color: isPicking ? '#378ADD' : 'rgba(220,230,245,0.46)' }} />
        )}
      </Box>
    </Tooltip>
  )
}
