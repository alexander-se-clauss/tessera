import { Box, FormControl, InputLabel, MenuItem, Select, Stack, Typography } from '@mui/material'
import type { ExtractedTile, TileType } from '../../../model/types'
import { MASK_PRESETS, type MaskPreset } from '../collisionMask'
import type { GroupDraft, TileOverride } from '../types'
import { TilePreviewImage } from './TilePreviewImage'
import { capitalize, presetLabel } from './tilesetEditorLabels'
import { inspectorSelectSx, previewPatternSx } from './tilesetEditorStyles'
import { MaskPresetSwatch } from './MaskPresetSwatch'
import { TILE_PREVIEW_EDITOR_SIZE } from './tilesetEditorConstants'
import type { useCollisionMask } from './useCollisionMask'

const TERRAIN_TILE_TYPE_OPTIONS: TileType[] = ['floor', 'wall', 'water']

type CollisionTabProps = {
  selectedTile: ExtractedTile
  selectedTileId: number
  activeGroup: GroupDraft
  activeOverride: TileOverride
  sourceImageUrl?: string
  tileWidth: number
  tileHeight: number
  effectiveType: TileType
  isObjectsGroup: boolean
  collisionMask: ReturnType<typeof useCollisionMask>
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
}

/** Collision mask, type and kind of the selected tile. */
export function CollisionTab({
  selectedTile,
  selectedTileId,
  activeGroup,
  activeOverride,
  sourceImageUrl,
  tileWidth,
  tileHeight,
  effectiveType,
  isObjectsGroup,
  collisionMask,
  onUpdateTileOverride,
}: CollisionTabProps) {
  const { mask, collisionMode, selectedPreset, dragPaint, setDragPaint, applyPreset, applyRectangle, handleCollisionModeChange } = collisionMask
  const objectKind = activeOverride.objectKind ?? 'object'
  const sourceOffsetX = Number(activeOverride.sourceOffsetX ?? 0)
  const sourceOffsetY = Number(activeOverride.sourceOffsetY ?? 0)
  const blockedColors = activeOverride.blockedColors ?? []
  const deletedPixels = activeOverride.deletedPixels ?? []

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, width: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <Box sx={{ width: '100%', minWidth: 0, border: '1px solid rgba(255,255,255,0.08)', p: 1.25, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
        <Box sx={{ position: 'relative', width: '100%', maxWidth: TILE_PREVIEW_EDITOR_SIZE, aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
          <TilePreviewImage
            tile={selectedTile}
            tileWidth={tileWidth}
            tileHeight={tileHeight}
            size="100%"
            sourceImageUrl={sourceImageUrl}
            sourceOffsetX={sourceOffsetX}
            sourceOffsetY={sourceOffsetY}
            blockedColors={blockedColors}
            deletedPixels={deletedPixels}
          />
          <Box sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: 'repeat(16, 1fr)', gridTemplateRows: 'repeat(16, 1fr)' }}>
            {mask.flatMap((row, y) =>
              row.map((filled, x) => (
                <Box
                  key={`${x}-${y}`}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    if (collisionMode !== 'custom') return
                    const mode = mask[y][x] ? 'erase' : 'fill'
                    setDragPaint({ anchorX: x, anchorY: y, mode })
                    applyRectangle(x, y, x, y, mode)
                  }}
                  onMouseEnter={() => {
                    if (!dragPaint || collisionMode !== 'custom') return
                    applyRectangle(dragPaint.anchorX, dragPaint.anchorY, x, y, dragPaint.mode)
                  }}
                  sx={{
                    borderRight: x < 15 ? '1px solid rgba(255,255,255,0.08)' : 'none',
                    borderBottom: y < 15 ? '1px solid rgba(255,255,255,0.08)' : 'none',
                    bgcolor: filled ? 'rgba(232,75,74,0.42)' : 'transparent',
                    cursor: collisionMode === 'custom' ? 'crosshair' : 'default',
                    '&:hover': {
                      bgcolor: filled ? 'rgba(232,75,74,0.56)' : 'rgba(255,255,255,0.08)',
                    },
                  }}
                />
              )),
            )}
          </Box>
        </Box>
      </Box>
      <Stack spacing={1.25} sx={{ minWidth: 0 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(${1 + (isObjectsGroup ? 0 : 1) + (effectiveType === 'object' ? 1 : 0)}, minmax(0, 1fr))`,
            gap: 1,
            alignItems: 'end',
            minWidth: 0,
          }}
        >
          <FormControl variant="standard" size="small" fullWidth>
            <InputLabel>Collision</InputLabel>
            <Select value={collisionMode} label="Collision" onChange={(event) => handleCollisionModeChange(event.target.value as 'solid' | 'nonSolid' | 'custom')} sx={inspectorSelectSx}>
              <MenuItem value="solid">Solid</MenuItem>
              <MenuItem value="nonSolid">Non-solid</MenuItem>
              <MenuItem value="custom">Custom</MenuItem>
            </Select>
          </FormControl>
          {!isObjectsGroup ? <FormControl variant="standard" size="small" fullWidth>
            <InputLabel>Type</InputLabel>
            <Select value={effectiveType} label="Type" onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { tileType: event.target.value as TileType })} sx={inspectorSelectSx}>
              {TERRAIN_TILE_TYPE_OPTIONS.map((option) => (
                <MenuItem key={option} value={option}>{capitalize(option)}</MenuItem>
              ))}
            </Select>
          </FormControl> : null}
          {effectiveType === 'object' ? (
            <FormControl variant="standard" size="small" fullWidth>
              <InputLabel>Kind</InputLabel>
              <Select
                value={objectKind}
                label="Kind"
                onChange={(event) => {
                  const nextKind = event.target.value as 'object' | 'door'
                  onUpdateTileOverride(selectedTileId, activeGroup.id, {
                    objectKind: nextKind,
                    objectCategory: nextKind === 'door' ? 'interactive' : activeOverride.objectCategory,
                    solid: nextKind === 'door' ? true : activeOverride.solid,
                  })
                }}
                sx={inspectorSelectSx}
              >
                <MenuItem value="object">Object</MenuItem>
                <MenuItem value="door">Door</MenuItem>
              </Select>
            </FormControl>
          ) : null}
        </Box>
        {collisionMode === 'custom' ? (
          <FormControl variant="standard" size="small" fullWidth>
            <InputLabel>Preset</InputLabel>
            <Select
              value={selectedPreset}
              label="Preset"
              onChange={(event) => applyPreset(event.target.value as MaskPreset)}
              sx={inspectorSelectSx}
              MenuProps={{
                slotProps: {
                  paper: {
                    sx: { maxHeight: 296, overflowY: 'auto', '& .MuiMenu-list': { py: 0.5 } },
                  },
                },
              }}
              renderValue={(value) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <MaskPresetSwatch preset={value as MaskPreset} />
                  <Typography sx={{ fontSize: 14, color: 'rgba(240,245,255,0.9)' }}>{presetLabel(value as MaskPreset)}</Typography>
                </Box>
              )}
            >
              {MASK_PRESETS.map((preset) => (
                <MenuItem key={preset} value={preset}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <MaskPresetSwatch preset={preset} />
                    <Typography sx={{ fontSize: 14 }}>{presetLabel(preset)}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : null}
        {objectKind === 'door' && effectiveType === 'object' ? (
          <Typography sx={{ fontSize: 12, color: '#8b949e', lineHeight: 1.45 }}>
            Door instances start closed, solid, and use a key trigger by default. Set open sprite and required item after placing.
          </Typography>
        ) : null}
      </Stack>
    </Box>
  )
}
