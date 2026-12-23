import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import ColorizeIcon from '@mui/icons-material/Colorize'
import DeleteIcon from '@mui/icons-material/Delete'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import StopIcon from '@mui/icons-material/Stop'
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExtractedTile, TileType } from '../../model/types'
import {
  buildEffectiveMask,
  cloneMask,
  customPreviewMask,
  defaultHitboxForType,
  deriveHitboxFromMask,
  emptyMask,
  hasAnyCollision,
  MASK_PRESETS,
  presetCollisionMask,
  tileOverrideCollisionMask,
  type MaskPreset,
} from './collisionMask'
import type {
  AnimationFrameRef,
  GroupDraft,
  ObjectStateDraftDef,
  ObjectStateTransitionDraft,
  TileOverride,
  TilesetOrganizeCollisionStepProps,
} from './types'
import { drawFilteredTile, normalizeColorHex, rgbToHex } from './tileset-editor/drawFilteredTile'
import { EmptySourceCanvas } from './tileset-editor/EmptySourceCanvas'
import { EmptySurface } from './tileset-editor/EmptySurface'
import { LayoutTileContextMenu, type LayoutTileContextMenuState, type LayoutTileMenuMode } from './tileset-editor/LayoutTileContextMenu'
import { SourceRegionPanel } from './tileset-editor/SourceRegionPanel'
import { TileGridPanel } from './tileset-editor/TileGridPanel'
import { TileGroupList } from './tileset-editor/TileGroupList'
import { TileLayoutPreview } from './tileset-editor/TileLayoutPreview'
import { TilePreviewImage } from './tileset-editor/TilePreviewImage'
import { capitalize } from './tileset-editor/tilesetEditorLabels'
import {
  inspectorFieldSx,
  inspectorSelectSx,
  miniActionSx,
  pixelModeButtonSx,
  previewPatternSx,
  stateCollisionSelectSx,
  stateInlineFieldSx,
  stateOffsetFieldSx,
} from './tileset-editor/tilesetEditorStyles'

const TERRAIN_TILE_TYPE_OPTIONS: TileType[] = ['floor', 'wall', 'water']
const TILE_SIZE = 16
const TILE_PREVIEW_EDITOR_SIZE = 256
const EMPTY_STATE_TILE_INDEX = -1
type PixelEditMode = 'delete' | 'color'

export function TilesetOrganizeCollisionStep({
  allTiles,
  approvedTiles,
  sourceImageUrl,
  sourceImageWidth = 0,
  sourceImageHeight = 0,
  sourceGridW = TILE_SIZE,
  sourceGridH = TILE_SIZE,
  importWorkspace = false,
  hasTargetTileset = true,
  sourceToolbarContent,
  targetSelector,
  crossTilesetTargets = [],
  onToggleSourceRegion,
  onCreateSourceRegionTile,
  activeGroup,
  groups,
  newGroupName,
  setNewGroupName,
  organizeSelectedTileIds,
  selectedLayoutTileId,
  draggedLayoutItem,
  onSetActiveGroupId,
  onSetSelectedLayoutTileId,
  onSetDraggedLayoutItem,
  onToggleTile,
  onAddGroup,
  onDeleteGroup,
  onAssignSelectedToGroup,
  onUpdateGroupDimension,
  onUpdateGroupTileType,
  onUpdateGroupMeta,
  onUpdateTileOverride,
  onAppendAnimationFrame,
  onMoveLayoutItem,
  onRemoveTileFromGroup,
  onMoveTileToGroup,
  onMoveTileToTilesetGroup,
  onDuplicateTileToGroup,
  onRemoveTileFromSpecificGroup,
}: TilesetOrganizeCollisionStepProps) {
  const [isCreatingGroup, setIsCreatingGroup] = useState(false)
  const assignedTileIds = useMemo(
    () => new Set(groups.flatMap((group) => group.tileRefs.map((ref) => ref.tileId))),
    [groups],
  )

  const unassignedTiles = useMemo(
    () => approvedTiles.filter((tile) => !assignedTileIds.has(tile.id)),
    [approvedTiles, assignedTileIds],
  )
  const sourceTiles = unassignedTiles

  const selectedTile = selectedLayoutTileId != null ? allTiles.find((tile) => tile.id === selectedLayoutTileId) ?? null : null
  const tileOverrides = ((activeGroup?.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)
  const tileOverride = selectedLayoutTileId != null ? tileOverrides[String(selectedLayoutTileId)] ?? {} : {}
  const effectiveType = (tileOverride.tileType ?? activeGroup?.metadata.tileType ?? 'floor') as TileType
  const defaultCollision = String(activeGroup?.metadata.defaultCollision ?? ((activeGroup?.metadata.solid ?? false) ? 'solid' : 'none'))
  const effectiveSolid = (tileOverride.solid ?? (defaultCollision === 'solid')) as boolean
  const [animationFramePickerTileId, setAnimationFramePickerTileId] = useState<number | null>(null)
  const [stateSpritePickerIdx, setStateSpritePickerIdx] = useState<number | null>(null)
  const [layoutContextMenu, setLayoutContextMenu] = useState<LayoutTileContextMenuState>(null)
  const [layoutMenuMode, setLayoutMenuMode] = useState<LayoutTileMenuMode>('root')
  const [pendingLastTileRemoval, setPendingLastTileRemoval] = useState<{ tileId: number; group: GroupDraft } | null>(null)
  const [toastMessage, setToastMessage] = useState('')
  const [flashGroupId, setFlashGroupId] = useState<string | null>(null)
  const [fadingTileId, setFadingTileId] = useState<number | null>(null)

  const framesForOverride = (override: TileOverride | undefined, baseTile: ExtractedTile | null): AnimationFrameRef[] => {
    const baseFrame = baseTile ? { tileId: baseTile.id, tileIndex: baseTile.index, x: 0, y: 0 } : null
    if (override?.animationFrames?.length) {
      return baseFrame && override.animationFrames[0]?.tileId !== baseFrame.tileId
        ? [baseFrame, ...override.animationFrames.filter((frame) => frame.tileId !== baseFrame.tileId)]
        : override.animationFrames
    }
    const legacyFrameIds = override?.animationFrameTileIds ?? []
    const frameIds = baseTile
      ? [baseTile.id, ...legacyFrameIds.filter((tileId) => tileId !== baseTile.id)]
      : legacyFrameIds
    return frameIds
      .map((tileId) => {
        const tile = allTiles.find((candidate) => candidate.id === tileId)
        return tile ? { tileId, tileIndex: tile.index, x: 0, y: 0 } : null
      })
      .filter((frame): frame is AnimationFrameRef => frame != null)
  }

  const appendAnimationFrameTile = (frameTile: ExtractedTile) => {
    if (animationFramePickerTileId == null || !activeGroup) return
    const baseTile = allTiles.find((tile) => tile.id === animationFramePickerTileId) ?? null
    const override = tileOverrides[String(animationFramePickerTileId)] ?? {}
    const frame = { tileId: frameTile.id, tileIndex: frameTile.index, x: 0, y: 0 }
    if (onAppendAnimationFrame) {
      onAppendAnimationFrame(animationFramePickerTileId, activeGroup.id, frame)
      return
    }
    const frames = [
      ...framesForOverride(override, baseTile),
      frame,
    ]
    onUpdateTileOverride(animationFramePickerTileId, activeGroup.id, {
      animationFrames: frames,
      animationFrameTileIds: frames.map((frame) => frame.tileId),
      animationFrameDuration: Number(override.animationFrameDuration ?? 120),
      animationLoop: true,
    })
  }

  const pickStateSpriteTile = (tile: ExtractedTile) => {
    if (stateSpritePickerIdx == null || !activeGroup) return
    const defs = (activeGroup.metadata.stateDefs ?? []) as ObjectStateDraftDef[]
    onUpdateGroupMeta(activeGroup.id, 'stateDefs', defs.map((s, i) => i === stateSpritePickerIdx ? { ...s, sprite: { ...s.sprite, tileIndex: tile.index, x: s.sprite.x ?? 0, y: s.sprite.y ?? 0 } } : s))
    setStateSpritePickerIdx(null)
  }

  const handleLayoutTileSelect = (tileId: number | null) => {
    onSetSelectedLayoutTileId(tileId)
  }

  const showToast = (message: string) => {
    setToastMessage(message)
  }

  const flashGroup = (groupId: string) => {
    setFlashGroupId(groupId)
    window.setTimeout(() => setFlashGroupId((current) => (current === groupId ? null : current)), 300)
  }

  const closeLayoutContextMenu = () => {
    setLayoutContextMenu(null)
    setLayoutMenuMode('root')
  }

  const handleMoveTileToGroup = (targetGroupId: string) => {
    if (!layoutContextMenu) return
    const targetGroup = groups.find((group) => group.id === targetGroupId)
    if (!targetGroup) return
    onMoveTileToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Moved to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const handleMoveTileToTilesetGroup = (targetTilesetId: number, targetGroupId: string) => {
    if (!layoutContextMenu || !onMoveTileToTilesetGroup) return
    const target = crossTilesetTargets
      .flatMap((tileset) => tileset.groups.map((group) => ({ tileset, group })))
      .find((candidate) => candidate.tileset.tilesetId === targetTilesetId && candidate.group.id === targetGroupId)
    if (!target) return
    onMoveTileToTilesetGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetTilesetId, targetGroupId)
    showToast(`Moved to ${target.tileset.tilesetName} / ${target.group.name}`)
    closeLayoutContextMenu()
  }

  const handleDuplicateTileToGroup = (targetGroupId: string) => {
    if (!layoutContextMenu) return
    const targetGroup = groups.find((group) => group.id === targetGroupId)
    if (!targetGroup) return
    onDuplicateTileToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Duplicated to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const removeContextTile = (tileId: number, group: GroupDraft) => {
    setFadingTileId(tileId)
    window.setTimeout(() => {
      onRemoveTileFromSpecificGroup(tileId, group.id)
      setFadingTileId((current) => (current === tileId ? null : current))
      showToast(`Removed from ${group.name}`)
    }, 200)
  }

  const handleRemoveContextTile = () => {
    if (!layoutContextMenu) return
    const group = groups.find((candidate) => candidate.id === layoutContextMenu.groupId)
    if (!group) return
    if (group.tileRefs.length === 1) {
      setPendingLastTileRemoval({ tileId: layoutContextMenu.tileId, group })
      closeLayoutContextMenu()
      return
    }
    removeContextTile(layoutContextMenu.tileId, group)
    closeLayoutContextMenu()
  }

  const contextMenuGroup = layoutContextMenu ? groups.find((group) => group.id === layoutContextMenu.groupId) ?? null : null
  const contextMenuTile = layoutContextMenu ? allTiles.find((tile) => tile.id === layoutContextMenu.tileId) ?? null : null
  const contextMenuTargetGroups = contextMenuGroup ? groups.filter((group) => group.id !== contextMenuGroup.id) : []

  return (
    <>
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          lg: importWorkspace ? 'minmax(0, 1fr) minmax(0, 350px)' : '280px minmax(0, 1fr) minmax(0, 350px)',
        },
        gap: 0,
        flex: 1,
        minHeight: 0,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {!importWorkspace ? (
        <Box sx={{ minWidth: 0, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', pb: 4, borderRight: '1px solid rgba(255,255,255,0.06)', pl: 1.5, pr: 1, pt: 1.5 }}>
          <TileGroupList
            groups={groups}
            activeGroupId={activeGroup?.id ?? null}
            unassignedCount={unassignedTiles.length}
            newGroupName={newGroupName}
            isCreatingGroup={isCreatingGroup}
            onSetIsCreatingGroup={setIsCreatingGroup}
            onSetNewGroupName={setNewGroupName}
            onSetActiveGroupId={onSetActiveGroupId}
            onAddGroup={() => {
              onAddGroup()
              setIsCreatingGroup(false)
            }}
            onDeleteGroup={onDeleteGroup}
          />
        </Box>
      ) : null}

      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
          overflowY: importWorkspace ? 'hidden' : 'auto',
          overflowX: 'hidden',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          p: 2,
        }}
      >
        {sourceImageUrl && onToggleSourceRegion ? (
          <SourceRegionPanel
            toolbarContent={sourceToolbarContent}
            imageUrl={sourceImageUrl}
            imageWidth={sourceImageWidth}
            imageHeight={sourceImageHeight}
            gridW={sourceGridW}
            gridH={sourceGridH}
            tiles={approvedTiles}
            selectedTileIds={organizeSelectedTileIds}
            isPickingAnimationFrame={animationFramePickerTileId != null || stateSpritePickerIdx != null}
            onToggleSourceRegion={onToggleSourceRegion}
            onPickAnimationFrameRegion={(region) => {
              const tile = onCreateSourceRegionTile?.(region)
              if (!tile) return
              if (stateSpritePickerIdx != null) { pickStateSpriteTile(tile); return }
              appendAnimationFrameTile(tile)
              setAnimationFramePickerTileId(null)
            }}
            onAssignSelected={onAssignSelectedToGroup}
            assignDisabled={!activeGroup || organizeSelectedTileIds.length === 0}
          />
        ) : (
          importWorkspace ? (
            <EmptySourceCanvas toolbarContent={sourceToolbarContent} />
          ) : (
            <TileGridPanel
              tiles={sourceTiles}
              selectedTileIds={organizeSelectedTileIds}
              tileWidth={sourceGridW}
              tileHeight={sourceGridH}
              isPickingAnimationFrame={animationFramePickerTileId != null || stateSpritePickerIdx != null}
              onToggleTile={onToggleTile}
              onPickAnimationFrameTile={(tileId) => {
                const tile = allTiles.find((candidate) => candidate.id === tileId)
                if (!tile) return
                if (stateSpritePickerIdx != null) { pickStateSpriteTile(tile); return }
                appendAnimationFrameTile(tile)
                setAnimationFramePickerTileId(null)
              }}
              onAssignSelected={onAssignSelectedToGroup}
              assignDisabled={!activeGroup || organizeSelectedTileIds.length === 0}
            />
          )
        )}

      </Box>

      <Box
        sx={{
          minWidth: 0,
          minHeight: 0,
          width: 'auto',
          maxWidth: '100%',
          height: '100%',
          maxHeight: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 3,
          overflowY: 'auto',
          overflowX: 'hidden',
          p: 2,
          '& > *': {
            minWidth: 0,
            maxWidth: '100%',
            width: '100%',
            flexShrink: 0,
          },
        }}
      >
        {importWorkspace && !hasTargetTileset ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Select a tileset to edit.
          </Typography>
        ) : (
          <>
            {targetSelector}
            <GroupPropertiesPanel
              activeGroup={activeGroup}
              onUpdateGroupDimension={onUpdateGroupDimension}
              onUpdateGroupTileType={onUpdateGroupTileType}
              onDeleteGroup={onDeleteGroup}
            />
            <TileLayoutPreview
              activeGroup={activeGroup}
              groups={groups}
              tiles={allTiles}
              selectedTileId={selectedLayoutTileId}
              draggedItem={draggedLayoutItem}
              tileOverrides={tileOverrides}
              sourceImageUrl={sourceImageUrl}
              tileWidth={sourceGridW}
              tileHeight={sourceGridH}
              highlightedTileId={layoutContextMenu?.tileId ?? null}
              fadingTileId={fadingTileId}
              flashActive={activeGroup?.id === flashGroupId}
              onSetSelectedTileId={handleLayoutTileSelect}
              onSetDraggedLayoutItem={onSetDraggedLayoutItem}
              onMoveLayoutItem={onMoveLayoutItem}
              onRemoveTile={onRemoveTileFromGroup}
              onOpenContextMenu={(tileId, event, mobile = false, groupId) => {
                const targetGroupId = groupId ?? activeGroup?.id
                if (!targetGroupId) return
                setLayoutContextMenu({
                  tileId,
                  groupId: targetGroupId,
                  x: mobile ? window.innerWidth / 2 : event.clientX,
                  y: mobile ? window.innerHeight / 2 : event.clientY,
                  mobile,
                })
                setLayoutMenuMode('root')
              }}
            />
            <TileCollisionEditor
              selectedTile={selectedTile}
              selectedTileId={selectedLayoutTileId}
              allTiles={allTiles}
              activeGroup={activeGroup}
              sourceImageUrl={sourceImageUrl}
              tileWidth={sourceGridW}
              tileHeight={sourceGridH}
              effectiveType={effectiveType}
              effectiveSolid={effectiveSolid}
              isPickingAnimationFrame={animationFramePickerTileId === selectedLayoutTileId}
              onStartAnimationFramePick={() => {
                if (selectedLayoutTileId != null) setAnimationFramePickerTileId(selectedLayoutTileId)
              }}
              onUpdateTileOverride={onUpdateTileOverride}
              onUpdateGroupMeta={onUpdateGroupMeta}
              stateSpritePickerIdx={stateSpritePickerIdx}
              onStartStateSpritePick={(idx) => setStateSpritePickerIdx(idx)}
            />
          </>
        )}
      </Box>
    </Box>
    <LayoutTileContextMenu
      open={layoutContextMenu != null && contextMenuGroup != null && contextMenuTile != null}
      state={layoutContextMenu}
      mode={layoutMenuMode}
      group={contextMenuGroup}
      targetGroups={contextMenuTargetGroups}
      crossTilesetTargets={crossTilesetTargets}
      onModeChange={setLayoutMenuMode}
      onClose={closeLayoutContextMenu}
      onMove={handleMoveTileToGroup}
      onMoveToTileset={handleMoveTileToTilesetGroup}
      onDuplicate={handleDuplicateTileToGroup}
      onRemove={handleRemoveContextTile}
    />
    <Dialog
      open={pendingLastTileRemoval != null}
      onClose={() => setPendingLastTileRemoval(null)}
      slotProps={{ paper: { sx: { bgcolor: '#1a1f26', color: '#d6dee8', border: '1px solid rgba(255,255,255,0.10)', borderRadius: 2 } } }}
    >
      <DialogTitle sx={{ fontSize: 16 }}>Remove last tile?</DialogTitle>
      <DialogContent sx={{ fontSize: 13, color: '#8f9baa' }}>
        This will empty the {pendingLastTileRemoval?.group.name} group. Continue?
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setPendingLastTileRemoval(null)} sx={miniActionSx}>Cancel</Button>
        <Button
          onClick={() => {
            if (pendingLastTileRemoval) removeContextTile(pendingLastTileRemoval.tileId, pendingLastTileRemoval.group)
            setPendingLastTileRemoval(null)
          }}
          sx={{ ...miniActionSx, color: '#E24B4A', borderColor: 'rgba(226,75,74,0.35)' }}
        >
          Remove
        </Button>
      </DialogActions>
    </Dialog>
    <Snackbar
      open={Boolean(toastMessage)}
      message={toastMessage}
      autoHideDuration={2000}
      onClose={() => setToastMessage('')}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      slotProps={{ content: { sx: { bgcolor: '#1a1f26', color: '#d6dee8', border: '1px solid rgba(255,255,255,0.10)' } } }}
    />
    </>
  )
}

function TileCollisionEditor({
  selectedTile,
  selectedTileId,
  allTiles,
  activeGroup,
  sourceImageUrl,
  tileWidth,
  tileHeight,
  effectiveType,
  effectiveSolid,
  isPickingAnimationFrame,
  onStartAnimationFramePick,
  onUpdateTileOverride,
  onUpdateGroupMeta,
  stateSpritePickerIdx,
  onStartStateSpritePick,
}: {
  selectedTile: ExtractedTile | null
  selectedTileId: number | null
  allTiles: ExtractedTile[]
  activeGroup: GroupDraft | null
  sourceImageUrl?: string
  tileWidth: number
  tileHeight: number
  effectiveType: TileType
  effectiveSolid: boolean
  isPickingAnimationFrame: boolean
  onStartAnimationFramePick: () => void
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
  onUpdateGroupMeta: (groupId: string, key: string, value: unknown) => void
  stateSpritePickerIdx: number | null
  onStartStateSpritePick: (stateIdx: number) => void
}) {
  const activeOverride = useMemo(
    () =>
      selectedTileId != null && activeGroup
        ? ((((activeGroup.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(selectedTileId)] ?? {}) as TileOverride)
        : {},
    [activeGroup, selectedTileId],
  )
  const [selectedPreset, setSelectedPreset] = useState<MaskPreset>('full')
  const [dragPaint, setDragPaint] = useState<{
    anchorX: number
    anchorY: number
    mode: 'fill' | 'erase'
  } | null>(null)
  const mask = useMemo(
    () => buildEffectiveMask(tileOverrideCollisionMask(activeOverride), effectiveSolid),
    [activeOverride, effectiveSolid],
  )
  const collisionMode = activeOverride.collisionMask ? 'custom' : effectiveSolid ? 'solid' : 'nonSolid'
  const objectKind = activeOverride.objectKind ?? 'object'
  const sourceOffsetX = Number(activeOverride.sourceOffsetX ?? 0)
  const sourceOffsetY = Number(activeOverride.sourceOffsetY ?? 0)
  const blockedColors = activeOverride.blockedColors ?? []
  const deletedPixels = activeOverride.deletedPixels ?? []
  const isObjectsGroup = effectiveType === 'object' || String(activeGroup?.metadata.tileType) === 'object' || String(activeGroup?.metadata.systemRole) === 'objects' || activeGroup?.name === 'Objects'
  const animationFrames = useMemo<AnimationFrameRef[]>(() => {
    if (!selectedTile) return []
    const baseFrame: AnimationFrameRef = { tileId: selectedTile.id, tileIndex: selectedTile.index, x: 0, y: 0 }
    if (activeOverride.animationFrames?.length) {
      const storedFrames = activeOverride.animationFrames
      return storedFrames[0]?.tileId === selectedTile.id
        ? storedFrames
        : [baseFrame, ...storedFrames.filter((frame) => frame.tileId !== selectedTile.id)]
    }
    const legacyFrameIds = activeOverride.animationFrameTileIds ?? []
    const frameIds = legacyFrameIds.includes(selectedTile.id) ? legacyFrameIds : [selectedTile.id, ...legacyFrameIds]
    return frameIds
      .map((tileId) => {
        const tile = allTiles.find((candidate) => candidate.id === tileId)
        return tile ? { tileId, tileIndex: tile.index, x: 0, y: 0 } : null
      })
      .filter((frame): frame is AnimationFrameRef => frame != null)
  }, [activeOverride.animationFrameTileIds, activeOverride.animationFrames, allTiles, selectedTile])
  const [activeEditorTab, setActiveEditorTab] = useState<'pixels' | 'collision' | 'animation' | 'states'>('pixels')
  const [pixelEditMode, setPixelEditMode] = useState<PixelEditMode>('delete')
  const [isAnimationPreviewing, setIsAnimationPreviewing] = useState(false)
  const [previewFrameIndex, setPreviewFrameIndex] = useState(0)
  const [selectedAnimationFrameIndex, setSelectedAnimationFrameIndex] = useState<number | null>(null)
  const previousAnimationFrameCountRef = useRef(0)

  useEffect(() => {
    const storedMask = activeOverride.collisionMask ?? null
    if (!storedMask) {
      setSelectedPreset('full')
      return
    }
    const matched = (MASK_PRESETS.filter((p) => p !== 'custom') as Exclude<MaskPreset, 'custom'>[]).find((p) => {
      const pm = presetCollisionMask(p)
      return pm.every((row, y) => row.every((v, x) => v === Boolean(storedMask[y]?.[x])))
    })
    setSelectedPreset(matched ?? 'custom')
  }, [activeOverride.collisionMask, selectedTileId])

  useEffect(() => {
    if (!dragPaint) return
    const stopDragging = () => setDragPaint(null)
    window.addEventListener('mouseup', stopDragging)
    return () => window.removeEventListener('mouseup', stopDragging)
  }, [dragPaint])

  useEffect(() => {
    if (!isAnimationPreviewing || animationFrames.length === 0) return undefined
    const interval = window.setInterval(() => {
      setPreviewFrameIndex((current) => (current + 1) % animationFrames.length)
    }, Math.max(20, Number(activeOverride.animationFrameDuration ?? 120)))
    return () => window.clearInterval(interval)
  }, [activeOverride.animationFrameDuration, animationFrames.length, isAnimationPreviewing])

  useEffect(() => {
    const previousCount = previousAnimationFrameCountRef.current
    previousAnimationFrameCountRef.current = animationFrames.length
    if (animationFrames.length === 0) {
      setIsAnimationPreviewing(false)
      setPreviewFrameIndex(0)
      setSelectedAnimationFrameIndex(null)
      return
    }
    setPreviewFrameIndex((current) => Math.min(current, animationFrames.length - 1))
    if (animationFrames.length > previousCount) {
      setSelectedAnimationFrameIndex(animationFrames.length - 1)
      return
    }
    setSelectedAnimationFrameIndex((current) => current == null ? 0 : Math.min(current, animationFrames.length - 1))
  }, [animationFrames.length])

  const applyPreset = (preset: MaskPreset) => {
    if (selectedTileId == null || !activeGroup) return
    if (preset === 'custom') {
      setSelectedPreset('custom')
      const nextMask = emptyMask()
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: false,
        collisionMask: nextMask,
        hitbox: deriveHitboxFromMask(nextMask),
      })
      return
    }
    setSelectedPreset(preset)
    const nextMask = presetCollisionMask(preset)
    const nextSolid = hasAnyCollision(nextMask)
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: nextSolid,
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask),
    })
  }

  const applyRectangle = (anchorX: number, anchorY: number, targetX: number, targetY: number, mode: 'fill' | 'erase') => {
    if (selectedTileId == null || !activeGroup) return
    setSelectedPreset('custom')
    const nextMask = cloneMask(mask)
    const minX = Math.min(anchorX, targetX)
    const maxX = Math.max(anchorX, targetX)
    const minY = Math.min(anchorY, targetY)
    const maxY = Math.max(anchorY, targetY)

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        nextMask[y][x] = mode === 'fill'
      }
    }

    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: hasAnyCollision(nextMask),
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask),
    })
  }

  const handleCollisionModeChange = (mode: 'solid' | 'nonSolid' | 'custom') => {
    if (selectedTileId == null || !activeGroup) return

    if (mode === 'solid') {
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: true,
        collisionMask: undefined,
        hitbox: defaultHitboxForType(effectiveType, true),
      })
      return
    }

    if (mode === 'nonSolid') {
      onUpdateTileOverride(selectedTileId, activeGroup.id, {
        solid: false,
        collisionMask: undefined,
        hitbox: defaultHitboxForType(effectiveType, false),
      })
      return
    }

    setSelectedPreset('custom')
    const nextMask = emptyMask()
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      solid: false,
      collisionMask: nextMask,
      hitbox: deriveHitboxFromMask(nextMask),
    })
  }

  const writeAnimationFrames = (frames: AnimationFrameRef[]) => {
    if (selectedTileId == null || !activeGroup || !selectedTile) return
    const baseFrame: AnimationFrameRef = { tileId: selectedTile.id, tileIndex: selectedTile.index, x: frames[0]?.x ?? 0, y: frames[0]?.y ?? 0 }
    const normalizedFrames = [
      baseFrame,
      ...frames.filter((frame, index) => index > 0 && frame.tileId !== selectedTile.id),
    ]
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      animationFrames: normalizedFrames,
      animationFrameTileIds: normalizedFrames.map((frame) => frame.tileId),
      animationFrameDuration: Number(activeOverride.animationFrameDuration ?? 120),
      animationLoop: normalizedFrames.length > 0 ? true : undefined,
    })
  }

  const updateAnimationFrame = (frameIndex: number, updates: Partial<AnimationFrameRef>) => {
    writeAnimationFrames(animationFrames.map((frame, index) => (index === frameIndex ? { ...frame, ...updates } : frame)))
  }

  const removeAnimationFrame = (frameIndex: number) => {
    if (frameIndex === 0) return
    writeAnimationFrames(animationFrames.filter((_, index) => index !== frameIndex))
  }

  const selectedAnimationFrame = selectedAnimationFrameIndex != null ? animationFrames[selectedAnimationFrameIndex] ?? null : null
  const displayedAnimationFrame = isAnimationPreviewing ? animationFrames[previewFrameIndex] ?? null : selectedAnimationFrame
  const displayedAnimationFrameTile = displayedAnimationFrame
    ? allTiles.find((tile) => tile.id === displayedAnimationFrame.tileId || tile.index === displayedAnimationFrame.tileIndex) ?? null
    : null
  const displayedAnimationFrameOverride = displayedAnimationFrameTile
    ? (((activeGroup?.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(displayedAnimationFrameTile.id)] ?? {}) as TileOverride
    : {}

  const addBlockedColor = (color: string) => {
    if (selectedTileId == null || !activeGroup) return
    const normalized = normalizeColorHex(color)
    if (!normalized || blockedColors.includes(normalized)) return
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      blockedColors: [...blockedColors, normalized],
    })
  }

  const removeBlockedColor = (color: string) => {
    if (selectedTileId == null || !activeGroup) return
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      blockedColors: blockedColors.filter((candidate) => candidate !== color),
    })
  }

  const toggleDeletedPixel = (x: number, y: number) => {
    if (selectedTileId == null || !activeGroup) return
    const key = `${x},${y}`
    onUpdateTileOverride(selectedTileId, activeGroup.id, {
      deletedPixels: deletedPixels.includes(key)
        ? deletedPixels.filter((candidate) => candidate !== key)
        : [...deletedPixels, key],
    })
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, width: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <Typography sx={{ fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
        Tile properties
      </Typography>
      {!selectedTile || !activeGroup || selectedTileId == null ? (
        <EmptySurface message="Select a tile in the layout preview to edit its properties." />
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%', minWidth: 0, overflowX: 'hidden' }}>
          <Tabs
            value={activeEditorTab}
            onChange={(_, value) => setActiveEditorTab(value as 'pixels' | 'collision' | 'animation' | 'states')}
            variant="fullWidth"
            sx={{
              width: '100%',
              minWidth: 0,
              minHeight: 34,
              maxWidth: '100%',
              borderBottom: '1px solid rgba(255,255,255,0.07)',
              '& .MuiTabs-scroller': {
                minWidth: 0,
              },
              '& .MuiTabs-flexContainer': {
                minWidth: 0,
              },
              '& .MuiTab-root': {
                minWidth: 0,
                minHeight: 34,
                px: 1,
                fontSize: 12,
                textTransform: 'none',
                color: '#8b949e',
              },
              '& .Mui-selected': {
                color: '#5d9eff',
              },
              '& .MuiTabs-indicator': {
                backgroundColor: '#5d9eff',
              },
            }}
          >
            <Tab value="pixels" label="Pixels" />
            <Tab value="collision" label="Collision" />
            <Tab value="animation" label="Animation" />
            {isObjectsGroup && <Tab value="states" label="States" />}
          </Tabs>

          {activeEditorTab === 'collision' ? (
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
          ) : null}

          {activeEditorTab === 'animation' ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, overflowX: 'hidden' }}>
              <Box sx={{ width: '100%', minWidth: 0, border: '1px solid rgba(255,255,255,0.08)', p: 1.25, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
                <Box sx={{ width: '100%', maxWidth: TILE_PREVIEW_EDITOR_SIZE, aspectRatio: '1 / 1', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
                  {displayedAnimationFrameTile && displayedAnimationFrame ? (
                    <TilePreviewImage
                      tile={displayedAnimationFrameTile}
                      tileWidth={tileWidth}
                      tileHeight={tileHeight}
                      size="100%"
                      sourceImageUrl={sourceImageUrl}
                      sourceOffsetX={(displayedAnimationFrameOverride.sourceOffsetX ?? 0) + Number(displayedAnimationFrame.x ?? 0)}
                      sourceOffsetY={(displayedAnimationFrameOverride.sourceOffsetY ?? 0) + Number(displayedAnimationFrame.y ?? 0)}
                      blockedColors={displayedAnimationFrameOverride.blockedColors ?? []}
                      deletedPixels={displayedAnimationFrameOverride.deletedPixels ?? []}
                    />
                  ) : (
                    <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>No frame selected</Typography>
                  )}
                </Box>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) 30px', gap: 0.75, alignItems: 'center', minWidth: 0 }}>
                <Tooltip title={isPickingAnimationFrame ? 'Click a tile on canvas' : 'Add frame'}>
                  <IconButton
                    onClick={onStartAnimationFramePick}
                    sx={{
                      width: 30,
                      height: 30,
                      borderRadius: '8px',
                      border: isPickingAnimationFrame ? '1px solid rgba(55,138,221,0.55)' : '1px solid rgba(255,255,255,0.07)',
                      bgcolor: isPickingAnimationFrame ? 'rgba(55,138,221,0.12)' : 'transparent',
                      color: isPickingAnimationFrame ? '#378ADD' : '#8b949e',
                      '&:hover': { bgcolor: isPickingAnimationFrame ? 'rgba(55,138,221,0.18)' : 'rgba(255,255,255,0.08)' },
                    }}
                  >
                    <AddIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>
                {animationFrames.length === 0 ? (
                  <Box sx={{ border: '1px dashed rgba(255,255,255,0.10)', borderRadius: 1, px: 1, py: 0.8, bgcolor: 'rgba(255,255,255,0.018)', minWidth: 0 }}>
                    <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>Click + then select tiles from the canvas</Typography>
                  </Box>
                ) : (
                  <Box sx={{ display: 'flex', gap: '6px', minWidth: 0, overflowX: 'auto', py: 0.5, px: 0.25 }}>
                    {animationFrames.map((frame, frameIndex) => {
                      const frameTile = allTiles.find((tile) => tile.id === frame.tileId || tile.index === frame.tileIndex)
                      const frameOverride = frameTile
                        ? (((activeGroup.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(frameTile.id)] ?? {}) as TileOverride
                        : {}
                      const isPreviewFrame = isAnimationPreviewing && frameIndex === previewFrameIndex
                      const isSelectedFrame = selectedAnimationFrameIndex === frameIndex
                      const isBaseFrame = frameIndex === 0
                      return (
                        <Box
                          key={`${frame.tileId}-${frameIndex}`}
                          onClick={() => setSelectedAnimationFrameIndex(frameIndex)}
                          sx={{
                            position: 'relative',
                            flex: '0 0 auto',
                            width: 44,
                            height: 44,
                            display: 'grid',
                            placeItems: 'center',
                            p: 0.55,
                            border: isPreviewFrame
                              ? '1px solid rgba(246,196,83,0.82)'
                              : isSelectedFrame
                                ? '1px solid rgba(55,138,221,0.72)'
                                : '1px solid rgba(255,255,255,0.08)',
                            borderRadius: 1,
                            bgcolor: isPreviewFrame
                              ? 'rgba(246,196,83,0.13)'
                              : isSelectedFrame
                                ? 'rgba(55,138,221,0.10)'
                                : 'rgba(255,255,255,0.03)',
                            boxShadow: isPreviewFrame ? '0 0 0 2px rgba(246,196,83,0.10)' : 'none',
                            cursor: 'pointer',
                            '&:hover .frame-delete': { opacity: isBaseFrame ? 0 : 1 },
                          }}
                        >
                          {!isBaseFrame ? (
                            <IconButton
                              className="frame-delete"
                              onClick={(event) => {
                                event.stopPropagation()
                                setIsAnimationPreviewing(false)
                                removeAnimationFrame(frameIndex)
                              }}
                              sx={{
                                position: 'absolute',
                                top: -6,
                                right: -6,
                                width: 18,
                                height: 18,
                                opacity: 0,
                                borderRadius: '999px',
                                bgcolor: 'rgba(226,75,74,0.18)',
                                color: '#E24B4A',
                                transition: 'opacity 120ms ease',
                                '&:hover': { bgcolor: 'rgba(226,75,74,0.28)' },
                              }}
                            >
                              <CloseIcon sx={{ fontSize: 11 }} />
                            </IconButton>
                          ) : null}
                          {frameTile ? (
                            <TilePreviewImage
                              tile={frameTile}
                              tileWidth={tileWidth}
                              tileHeight={tileHeight}
                              size={32}
                              sourceImageUrl={sourceImageUrl}
                              sourceOffsetX={(frameOverride.sourceOffsetX ?? 0) + Number(frame.x ?? 0)}
                              sourceOffsetY={(frameOverride.sourceOffsetY ?? 0) + Number(frame.y ?? 0)}
                              blockedColors={frameOverride.blockedColors ?? []}
                              deletedPixels={frameOverride.deletedPixels ?? []}
                              sx={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: '4px', bgcolor: '#0d0d0d' }}
                            />
                          ) : (
                            <Box sx={{ width: 32, height: 32, border: '1px solid rgba(255,255,255,0.10)', borderRadius: '4px', bgcolor: 'rgba(255,255,255,0.035)' }} />
                          )}
                        </Box>
                      )
                    })}
                  </Box>
                )}
                <Tooltip title={isAnimationPreviewing ? 'Stop preview' : 'Preview animation'}>
                  <span>
                    <IconButton
                      disabled={animationFrames.length === 0}
                      onClick={() => {
                        if (animationFrames.length === 0) return
                        setIsAnimationPreviewing((current) => {
                          if (!current) setPreviewFrameIndex(0)
                          return !current
                        })
                      }}
                      sx={{
                        width: 30,
                        height: 30,
                        borderRadius: '8px',
                        border: isAnimationPreviewing ? '1px solid rgba(226,75,74,0.55)' : '1px solid rgba(55,138,221,0.45)',
                        bgcolor: animationFrames.length === 0 ? 'transparent' : isAnimationPreviewing ? 'rgba(226,75,74,0.12)' : 'rgba(55,138,221,0.10)',
                        color: animationFrames.length === 0 ? 'rgba(255,255,255,0.22)' : isAnimationPreviewing ? '#E24B4A' : '#378ADD',
                        '&:hover': {
                          bgcolor: animationFrames.length === 0 ? 'transparent' : isAnimationPreviewing ? 'rgba(226,75,74,0.20)' : 'rgba(55,138,221,0.16)',
                        },
                      }}
                    >
                      {isAnimationPreviewing ? <StopIcon sx={{ fontSize: 17 }} /> : <PlayArrowIcon sx={{ fontSize: 17 }} />}
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: '58px 58px minmax(0, 1fr)', gap: 0.75, alignItems: 'end', minWidth: 0 }}>
                {selectedAnimationFrame && selectedAnimationFrameIndex != null ? (
                  <>
                  <TextField
                    label="X"
                    variant="standard"
                    size="small"
                    type="number"
                    value={Number(selectedAnimationFrame.x ?? 0)}
                    onChange={(event) => updateAnimationFrame(selectedAnimationFrameIndex, { x: Number(event.target.value) || 0 })}
                    sx={inspectorFieldSx}
                  />
                  <TextField
                    label="Y"
                    variant="standard"
                    size="small"
                    type="number"
                    value={Number(selectedAnimationFrame.y ?? 0)}
                    onChange={(event) => updateAnimationFrame(selectedAnimationFrameIndex, { y: Number(event.target.value) || 0 })}
                    sx={inspectorFieldSx}
                  />
                  </>
                ) : (
                  <>
                    <Box />
                    <Box />
                  </>
                )}
                <TextField
                  label="Frame duration (ms)"
                  variant="standard"
                  size="small"
                  type="number"
                  value={Number(activeOverride.animationFrameDuration ?? 120)}
                  onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { animationFrameDuration: Math.max(20, Number(event.target.value) || 120), animationLoop: true })}
                  sx={inspectorFieldSx}
                />
              </Box>
            </Box>
          ) : null}

          {activeEditorTab === 'states' && isObjectsGroup ? (
            <StatesTabContent
              activeGroup={activeGroup}
              selectedTile={selectedTile}
              defaultCollision={effectiveSolid ? 'solid' : 'passable'}
              objectKind={objectKind}
              allTiles={allTiles}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              sourceImageUrl={sourceImageUrl}
              onUpdateGroupMeta={onUpdateGroupMeta}
              stateSpritePickerIdx={stateSpritePickerIdx}
              onStartStateSpritePick={onStartStateSpritePick}
            />
          ) : null}

          {activeEditorTab === 'pixels' ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, minWidth: 0, overflowX: 'hidden' }}>
              <PixelEditorCanvas
                tile={selectedTile}
                tileWidth={tileWidth}
                tileHeight={tileHeight}
                sourceImageUrl={sourceImageUrl}
                sourceOffsetX={sourceOffsetX}
                sourceOffsetY={sourceOffsetY}
                blockedColors={blockedColors}
                deletedPixels={deletedPixels}
                mode={pixelEditMode}
                onTogglePixel={toggleDeletedPixel}
                onPickColor={addBlockedColor}
              />
              <Box sx={{ display: 'grid', gridTemplateColumns: '58px 58px minmax(0, 1fr)', gap: 1, alignItems: 'end', minWidth: 0 }}>
                <TextField label="X" variant="standard" size="small" type="number" value={sourceOffsetX} onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { sourceOffsetX: Number(event.target.value) || 0 })} sx={inspectorFieldSx} />
                <TextField label="Y" variant="standard" size="small" type="number" value={sourceOffsetY} onChange={(event) => onUpdateTileOverride(selectedTileId, activeGroup.id, { sourceOffsetY: Number(event.target.value) || 0 })} sx={inspectorFieldSx} />
                <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end', minWidth: 0, flexWrap: 'wrap' }}>
                  <Tooltip title="Delete pixel">
                    <IconButton onClick={() => setPixelEditMode('delete')} sx={pixelModeButtonSx(pixelEditMode === 'delete')}>
                      <DeleteIcon sx={{ fontSize: 17 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Block color">
                    <IconButton onClick={() => setPixelEditMode('color')} sx={pixelModeButtonSx(pixelEditMode === 'color')}>
                      <ColorizeIcon sx={{ fontSize: 17 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                {blockedColors.length > 0 ? (
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', minWidth: 0 }}>
                    {blockedColors.map((color) => (
                      <Button key={color} onClick={() => removeBlockedColor(color)} sx={{ ...miniActionSx, gap: 0.75, maxWidth: '100%', overflow: 'hidden' }}>
                        <Box sx={{ width: 12, height: 12, borderRadius: '2px', bgcolor: color, border: '1px solid rgba(255,255,255,0.18)' }} />
                        {color}
                      </Button>
                    ))}
                  </Box>
                ) : (
                  <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>No blocked colors.</Typography>
                )}
              </Box>
            </Box>
          ) : null}
        </Box>
      )}
    </Box>
  )
}

function StatesTabContent({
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
}: {
  tile: ExtractedTile | null
  tileWidth: number
  tileHeight: number
  sourceImageUrl?: string
  offsetX: number
  offsetY: number
  isPicking: boolean
  onClick: () => void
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
            sx={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: '4px', bgcolor: '#0d0d0d' }}
          />
        ) : (
          <AddIcon sx={{ fontSize: 18, color: isPicking ? '#378ADD' : 'rgba(220,230,245,0.46)' }} />
        )}
      </Box>
    </Tooltip>
  )
}

function GroupPropertiesPanel({
  activeGroup,
  onUpdateGroupDimension,
  onUpdateGroupTileType,
  onDeleteGroup,
}: {
  activeGroup: GroupDraft | null
  onUpdateGroupDimension: (groupId: string, key: 'width' | 'height', value: number) => void
  onUpdateGroupTileType: (groupId: string, tileType: TileType) => void
  onDeleteGroup: (groupId: string) => void
}) {
  if (!activeGroup) {
    return null
  }

  const isObjectsGroup = String(activeGroup.metadata.tileType) === 'object' || String(activeGroup.metadata.systemRole) === 'objects' || activeGroup.name === 'Objects'

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, width: '100%', minWidth: 0, maxWidth: '100%', overflowX: 'hidden' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: isObjectsGroup ? '52px 52px 28px' : 'minmax(0, 1fr) 52px 52px 28px', alignItems: 'end', gap: 1, width: '100%', minWidth: 0 }}>
        {!isObjectsGroup ? (
          <FormControl variant="standard" size="small" fullWidth sx={{ minWidth: 0 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={String(activeGroup.metadata.tileType ?? 'floor')}
              label="Type"
              onChange={(event) => onUpdateGroupTileType(activeGroup.id, event.target.value as TileType)}
              sx={inspectorSelectSx}
            >
              <MenuItem value="floor">Floor</MenuItem>
              <MenuItem value="wall">Wall</MenuItem>
              <MenuItem value="water">Water</MenuItem>
            </Select>
          </FormControl>
        ) : null}
        <TextField
          label="W"
          variant="standard"
          size="small"
          type="number"
          value={Number(activeGroup.metadata.width ?? 1)}
          onChange={(event) => onUpdateGroupDimension(activeGroup.id, 'width', Math.max(1, Number(event.target.value || 1)))}
          sx={inspectorFieldSx}
        />
        <TextField
          label="H"
          variant="standard"
          size="small"
          type="number"
          value={Number(activeGroup.metadata.height ?? 1)}
          onChange={(event) => onUpdateGroupDimension(activeGroup.id, 'height', Math.max(1, Number(event.target.value || 1)))}
          sx={inspectorFieldSx}
        />
        {!isObjectsGroup ? <Tooltip title="Delete group">
          <IconButton
            onClick={() => onDeleteGroup(activeGroup.id)}
            sx={{
              p: 0,
              width: 24,
              height: 24,
              borderRadius: '999px',
              color: '#ff7b72',
              border: '1px solid rgba(232,75,74,0.28)',
              background: 'rgba(232,75,74,0.08)',
              '&:hover': {
                color: '#ffb4ae',
                background: 'rgba(232,75,74,0.14)',
                borderColor: 'rgba(232,75,74,0.38)',
              },
            }}
          >
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip> : <Box />}
      </Box>

    </Box>
  )
}

function PixelEditorCanvas({
  tile,
  tileWidth,
  tileHeight,
  sourceImageUrl,
  sourceOffsetX,
  sourceOffsetY,
  blockedColors,
  deletedPixels,
  mode,
  onTogglePixel,
  onPickColor,
}: {
  tile: ExtractedTile
  tileWidth: number
  tileHeight: number
  sourceImageUrl?: string
  sourceOffsetX: number
  sourceOffsetY: number
  blockedColors: string[]
  deletedPixels: string[]
  mode: PixelEditMode
  onTogglePixel: (x: number, y: number) => void
  onPickColor: (color: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const originalImageDataRef = useRef<ImageData | null>(null)
  const isComposedTile = String(tile.hash).startsWith('existing-')
  const occurrence = tile.sourceOccurrences[0]
  const usesSourceSheet = Boolean(sourceImageUrl && occurrence && !isComposedTile)
  const usesComposedSheet = Boolean(isComposedTile && occurrence)
  const sourceX = usesSourceSheet || usesComposedSheet ? (occurrence?.x ?? 0) + sourceOffsetX : 0
  const sourceY = usesSourceSheet || usesComposedSheet ? (occurrence?.y ?? 0) + sourceOffsetY : 0
  const imageUrl = usesSourceSheet ? sourceImageUrl! : tile.imageUrl

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const image = new Image()
    image.onload = () => {
      const sourceCanvas = document.createElement('canvas')
      sourceCanvas.width = tileWidth
      sourceCanvas.height = tileHeight
      const sourceCtx = sourceCanvas.getContext('2d')
      if (sourceCtx) {
        sourceCtx.imageSmoothingEnabled = false
        sourceCtx.drawImage(image, sourceX, sourceY, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight)
        originalImageDataRef.current = sourceCtx.getImageData(0, 0, tileWidth, tileHeight)
      }
      drawFilteredTile(ctx, image, sourceX, sourceY, tileWidth, tileHeight, blockedColors, deletedPixels)
    }
    image.src = imageUrl
  }, [blockedColors, deletedPixels, imageUrl, sourceX, sourceY, tileHeight, tileWidth])

  const handlePixelClick = (x: number, y: number) => {
    if (mode === 'delete') {
      onTogglePixel(x, y)
      return
    }
    const imageData = originalImageDataRef.current
    if (!imageData) return
    const offset = (y * tileWidth + x) * 4
    if (imageData.data[offset + 3] === 0) return
    onPickColor(rgbToHex(imageData.data[offset], imageData.data[offset + 1], imageData.data[offset + 2]))
  }

  return (
    <Box sx={{ width: '100%', minWidth: 0, overflowX: 'hidden', border: '1px solid rgba(255,255,255,0.08)', p: 1.25, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...previewPatternSx }}>
      <Box sx={{ position: 'relative', width: '100%', maxWidth: TILE_PREVIEW_EDITOR_SIZE, minWidth: 0, aspectRatio: `${tileWidth} / ${tileHeight}`, overflow: 'hidden' }}>
        <Box component="canvas" ref={canvasRef} width={tileWidth} height={tileHeight} sx={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }} />
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${tileWidth}, 1fr)`, gridTemplateRows: `repeat(${tileHeight}, 1fr)` }}>
        {Array.from({ length: tileWidth * tileHeight }, (_, index) => {
          const x = index % tileWidth
          const y = Math.floor(index / tileWidth)
          const removed = deletedPixels.includes(`${x},${y}`)
          return (
            <Box
              key={`${x}-${y}`}
              onClick={() => handlePixelClick(x, y)}
              sx={{
                borderRight: x < tileWidth - 1 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                borderBottom: y < tileHeight - 1 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                bgcolor: removed ? 'rgba(77,156,255,0.32)' : 'transparent',
                cursor: mode === 'delete' ? 'crosshair' : 'copy',
                '&:hover': {
                  bgcolor: removed ? 'rgba(77,156,255,0.42)' : 'rgba(255,255,255,0.08)',
                },
              }}
            />
          )
        })}
        </Box>
      </Box>
    </Box>
  )
}

function MaskPresetSwatch({ preset }: { preset: MaskPreset }) {
  const preview = preset === 'custom' ? customPreviewMask() : presetCollisionMask(preset)
  return (
    <Box
      sx={{
        width: 24,
        height: 24,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gridTemplateRows: 'repeat(4, 1fr)',
        gap: '1px',
        flexShrink: 0,
      }}
    >
      {Array.from({ length: 16 }, (_, index) => {
        const x = (index % 4) * 4
        const y = Math.floor(index / 4) * 4
        const filled = preview.slice(y, y + 4).some((row) => row.slice(x, x + 4).some(Boolean))
        return (
          <Box
            key={index}
            sx={{
              borderRadius: '2px',
              background: filled ? 'rgba(232,75,74,0.78)' : preset === 'center' || preset === 'custom' ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.08)',
              border: filled ? '1px solid rgba(232,75,74,0.16)' : '1px solid transparent',
            }}
          />
        )
      })}
    </Box>
  )
}

function presetLabel(preset: MaskPreset) {
  if (preset === 'top') return 'Top half'
  if (preset === 'bottom') return 'Bottom half'
  if (preset === 'cornerTl') return 'Corner top left'
  if (preset === 'cornerTr') return 'Corner top right'
  if (preset === 'cornerBl') return 'Corner bottom left'
  if (preset === 'cornerBr') return 'Corner bottom right'
  if (preset === 'notCornerTl') return 'Without top left corner'
  if (preset === 'notCornerTr') return 'Without top right corner'
  if (preset === 'notCornerBl') return 'Without bottom left corner'
  if (preset === 'notCornerBr') return 'Without bottom right corner'
  if (preset === 'custom') return 'Custom'
  if (preset === 'full') return 'Full'
  if (preset === 'left') return 'Left half'
  if (preset === 'right') return 'Right half'
  if (preset === 'center') return 'Center block'
  return capitalize(preset)
}
