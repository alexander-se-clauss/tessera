import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Snackbar, Typography } from '@mui/material'
import { useMemo, useState } from 'react'
import type { ExtractedTile, TileType } from '../../model/types'
import type { AnimationFrameRef, GroupDraft, ObjectStateDraftDef, TileOverride, TilesetOrganizeCollisionStepProps } from './types'
import { EmptySourceCanvas } from './tileset-editor/EmptySourceCanvas'
import { LayoutTileContextMenu, type LayoutTileContextMenuState, type LayoutTileMenuMode } from './tileset-editor/LayoutTileContextMenu'
import { SourceRegionPanel } from './tileset-editor/SourceRegionPanel'
import { TileGridPanel } from './tileset-editor/TileGridPanel'
import { TileGroupList } from './tileset-editor/TileGroupList'
import { TileLayoutPreview } from './tileset-editor/TileLayoutPreview'
import { miniActionSx } from './tileset-editor/tilesetEditorStyles'
import { GroupPropertiesPanel } from './tileset-editor/GroupPropertiesPanel'
import { TileCollisionEditor } from './tileset-editor/TileCollisionEditor'

const TILE_SIZE = 16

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
