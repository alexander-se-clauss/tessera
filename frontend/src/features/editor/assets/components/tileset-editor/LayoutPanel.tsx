import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import { Box, Button, Snackbar, Typography } from '@mui/material'
import { useState } from 'react'
import type { Tileset } from '../../../model/types'
import { tileOverridesOf } from '../tileOverrideEdits'
import type { GroupDraft } from '../types'
import { isUploaded } from '../uploadedTile'
import type { TileActions } from '../useTileActions'
import type { TilePicker } from '../useTilePicker'
import type { TilesetWorkspace } from '../useTilesetWorkspace'
import { AppDialog } from '../../../components/AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../../../components/dialogButtonStyles'
import { miniActionSx } from '../../../components/miniActionSx'
import { LayoutTileContextMenu, type LayoutTileContextMenuState, type LayoutTileMenuMode } from './LayoutTileContextMenu'
import { TileLayoutPreview } from './TileLayoutPreview'
import { hintSx } from './tilesetEditorStyles'

type LayoutPanelProps = {
  workspace: TilesetWorkspace
  actions: TileActions
  picker: TilePicker
  /** All tilesets to which a tile can be moved. */
  tilesets: Tileset[]
  /** Tiles to highlight, because they were just added. */
  addedTileIds: number[]
  /** Off, if the source image next to it has the button already. */
  hasCancelButton?: boolean
  isSourceOpen: boolean
  onOpenSource: () => void
}

/** The layout of the active group, headed by its name, with the context menu of its tiles. */
export function LayoutPanel({ workspace, actions, picker, tilesets, addedTileIds, hasCancelButton = true, isSourceOpen, onOpenSource }: LayoutPanelProps) {
  const { activeGroup, groups, tiles, tileset } = workspace
  const moveTargets = tileMoveTargets(tilesets, tileset?.id)
  const [layoutContextMenu, setLayoutContextMenu] = useState<LayoutTileContextMenuState>(null)
  const [layoutMenuMode, setLayoutMenuMode] = useState<LayoutTileMenuMode>('root')
  const [pendingLastTileRemoval, setPendingLastTileRemoval] = useState<{ tileId: number; group: GroupDraft } | null>(null)
  const [toastMessage, setToastMessage] = useState('')
  const [flashGroupId, setFlashGroupId] = useState<string | null>(null)
  const [fadingTileId, setFadingTileId] = useState<number | null>(null)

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
    actions.moveToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Moved to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const handleMoveTileToTilesetGroup = (targetTilesetId: number, targetGroupId: string) => {
    if (!layoutContextMenu) return
    const target = moveTargets
      .flatMap((tileset) => tileset.groups.map((group) => ({ tileset, group })))
      .find((candidate) => candidate.tileset.tilesetId === targetTilesetId && candidate.group.id === targetGroupId)
    if (!target) return
    actions.moveToTileset(layoutContextMenu.tileId, layoutContextMenu.groupId, targetTilesetId, targetGroupId)
    showToast(`Moved to ${target.tileset.tilesetName} / ${target.group.name}`)
    closeLayoutContextMenu()
  }

  const handleDuplicateTileToGroup = (targetGroupId: string) => {
    if (!layoutContextMenu) return
    const targetGroup = groups.find((group) => group.id === targetGroupId)
    if (!targetGroup) return
    actions.duplicateToGroup(layoutContextMenu.tileId, layoutContextMenu.groupId, targetGroupId)
    flashGroup(targetGroupId)
    showToast(`Duplicated to ${targetGroup.name}`)
    closeLayoutContextMenu()
  }

  const removeContextTile = (tileId: number, group: GroupDraft) => {
    setFadingTileId(tileId)
    window.setTimeout(() => {
      workspace.removeTile(tileId, group.id)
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
  const contextMenuTile = layoutContextMenu ? tiles.find((tile) => tile.id === layoutContextMenu.tileId) ?? null : null
  const contextMenuTargetGroups = contextMenuGroup ? groups.filter((group) => group.id !== contextMenuGroup.id) : []
  if (!tileset || !activeGroup) return null

  const openSourceButton = !isSourceOpen && (
    <Button startIcon={<AddPhotoAlternateIcon />} onClick={onOpenSource} sx={{ ...miniActionSx, flexShrink: 0, alignSelf: 'flex-start' }}>
      Add tiles from image
    </Button>
  )
  const isEmpty = activeGroup.tileRefs.length === 0

  return (
    <>
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, minHeight: 30 }}>
      <Typography noWrap sx={{ fontSize: 14, fontWeight: 600, color: 'rgba(240,245,255,0.92)' }}>{activeGroup.name}</Typography>
      {!isEmpty && openSourceButton}
    </Box>
    {picker.kind && (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography sx={{ fontSize: 12, color: '#5d9eff', lineHeight: 1.45 }}>
          {picker.kind === 'frame' ? 'Click a tile of any group to add it as a frame.' : 'Click a tile of any group to use it for the state.'}
        </Typography>
        {hasCancelButton && <Button onClick={picker.finish} sx={{ ...miniActionSx, flexShrink: 0 }}>Cancel (Esc)</Button>}
      </Box>
    )}
    <TileLayoutPreview
      activeGroup={activeGroup}
      tiles={tiles}
      selectedTileId={activeGroup.id === picker.editedGroup?.id ? picker.editedTileId : null}
      isPicking={picker.kind !== null}
      draggedItem={workspace.draggedItem}
      tileOverrides={tileOverridesOf(activeGroup)}
      tileWidth={tileset.tileWidth}
      tileHeight={tileset.tileHeight}
      highlightedTileId={layoutContextMenu?.tileId ?? null}
      fadingTileId={fadingTileId}
      addedTileIds={addedTileIds}
      flashActive={activeGroup.id === flashGroupId}
      isLarge={!isSourceOpen}
      onSetSelectedTileId={(tileId) => {
        if (!picker.kind) workspace.setSelectedTileId(tileId)
        else if (tileId != null) picker.pickLayoutTile(tileId)
      }}
      onSetDraggedLayoutItem={workspace.setDraggedItem}
      onMoveLayoutItem={workspace.moveLayoutItem}
      onRemoveTile={(tileId) => workspace.removeTile(tileId)}
      onOpenContextMenu={(tileId, event, mobile = false, groupId) => {
        const targetGroupId = groupId ?? activeGroup.id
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
    {isEmpty && !picker.kind && (
      <>
        <Typography sx={hintSx}>
          {isSourceOpen ? 'No tiles yet. Select them in the source image to add them to this group.' : 'No tiles yet. Cut them from an image.'}
        </Typography>
        {openSourceButton}
      </>
    )}
    <LayoutTileContextMenu
      open={layoutContextMenu != null && contextMenuGroup != null && contextMenuTile != null}
      state={layoutContextMenu}
      mode={layoutMenuMode}
      group={contextMenuGroup}
      targetGroups={contextMenuTargetGroups}
      crossTilesetTargets={contextMenuTile && isUploaded(contextMenuTile) ? moveTargets : []}
      onModeChange={setLayoutMenuMode}
      onClose={closeLayoutContextMenu}
      onMove={handleMoveTileToGroup}
      onMoveToTileset={handleMoveTileToTilesetGroup}
      onDuplicate={handleDuplicateTileToGroup}
      onRemove={handleRemoveContextTile}
    />
    <AppDialog
      open={pendingLastTileRemoval != null}
      onClose={() => setPendingLastTileRemoval(null)}
      title="Remove last tile?"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={() => setPendingLastTileRemoval(null)} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              if (pendingLastTileRemoval) removeContextTile(pendingLastTileRemoval.tileId, pendingLastTileRemoval.group)
              setPendingLastTileRemoval(null)
            }}
            sx={dialogPrimaryButtonSx}
          >
            Remove
          </Button>
        </>
      }
    >
      <Typography sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.5 }}>
        This will empty the {pendingLastTileRemoval?.group.name} group. Continue?
      </Typography>
    </AppDialog>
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

function tileMoveTargets(tilesets: Tileset[], currentId?: number) {
  return tilesets
    .filter((tileset) => tileset.assetType === 'environment' && tileset.id !== currentId && tileset.groups?.length)
    .map((tileset) => ({
      tilesetId: tileset.id,
      tilesetName: tileset.name,
      groups: tileset.groups.map((group) => ({
        id: String(group.id),
        name: group.name,
        width: Number(group.metadata?.width ?? 1),
        height: Number(group.metadata?.height ?? 1),
      })),
    }))
}
