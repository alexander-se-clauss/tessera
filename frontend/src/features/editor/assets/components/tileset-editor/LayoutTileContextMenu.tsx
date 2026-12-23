import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import { Box, Tooltip } from '@mui/material'
import type { SxProps, Theme } from '@mui/material/styles'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GroupDraft } from '../types'

export type LayoutTileContextMenuState = {
  tileId: number
  groupId: string
  x: number
  y: number
  mobile: boolean
} | null

export type LayoutTileMenuMode = 'root' | 'move' | 'moveTileset' | 'duplicate'

export function LayoutTileContextMenu({
  open,
  state,
  mode,
  group,
  targetGroups,
  crossTilesetTargets,
  onModeChange,
  onClose,
  onMove,
  onMoveToTileset,
  onDuplicate,
  onRemove,
}: {
  open: boolean
  state: LayoutTileContextMenuState
  mode: LayoutTileMenuMode
  group: GroupDraft | null
  targetGroups: GroupDraft[]
  crossTilesetTargets: Array<{ tilesetId: number; tilesetName: string; groups: Array<{ id: string; name: string; width: number; height: number }> }>
  onModeChange: (mode: LayoutTileMenuMode) => void
  onClose: () => void
  onMove: (targetGroupId: string) => void
  onMoveToTileset: (targetTilesetId: number, targetGroupId: string) => void
  onDuplicate: (targetGroupId: string) => void
  onRemove: () => void
}) {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const hasTargets = targetGroups.length > 0
  const crossTargets = crossTilesetTargets.flatMap((tileset) => tileset.groups.map((targetGroup) => ({ tileset, group: targetGroup })))
  const hasCrossTargets = crossTargets.length > 0
  const isMobile = Boolean(state?.mobile)

  useEffect(() => {
    if (open) setActiveIndex(0)
  }, [open, mode])

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      onClose()
    }
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key === 'ArrowLeft') {
        if (mode !== 'root') onModeChange('root')
        return
      }
      if (event.key === 'ArrowRight' && mode === 'root') {
        if (activeIndex === 0 && hasTargets) onModeChange('move')
        if (activeIndex === 1 && hasCrossTargets) onModeChange('moveTileset')
        if (activeIndex === 2 && hasTargets) onModeChange('duplicate')
        return
      }
      const maxIndex = mode === 'root' ? 3 : mode === 'moveTileset' ? crossTargets.length - 1 : targetGroups.length - 1
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActiveIndex((current) => Math.min(maxIndex, current + 1))
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActiveIndex((current) => Math.max(0, current - 1))
        return
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        if (mode === 'root') {
          if (activeIndex === 0 && hasTargets) onModeChange('move')
          else if (activeIndex === 1 && hasCrossTargets) onModeChange('moveTileset')
          else if (activeIndex === 2 && hasTargets) onModeChange('duplicate')
          else if (activeIndex === 3) onRemove()
          return
        }
        if (mode === 'moveTileset') {
          const target = crossTargets[activeIndex]
          if (target) onMoveToTileset(target.tileset.tilesetId, target.group.id)
          return
        }
        const target = targetGroups[activeIndex]
        if (!target) return
        if (mode === 'move') onMove(target.id)
        else onDuplicate(target.id)
      }
    }
    window.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeIndex, crossTargets, hasCrossTargets, hasTargets, mode, onClose, onDuplicate, onModeChange, onMove, onMoveToTileset, onRemove, open, targetGroups])

  if (!open || !state || !group) return null

  const left = isMobile ? '50%' : mode === 'root' ? state.x : Math.min(window.innerWidth - 204, state.x + 188)
  const top = isMobile ? '50%' : state.y
  const transform = isMobile ? 'translate(-50%, -50%)' : 'translateY(-4px)'
  const itemHeight = isMobile ? 40 : 32
  const menuSx: SxProps<Theme> = {
    position: 'fixed',
    left,
    top,
    transform,
    zIndex: 5000,
    minWidth: 184,
    p: '4px',
    bgcolor: '#1a1f26',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: '8px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
    animation: 'tile-context-menu-in 100ms ease-out',
    '@keyframes tile-context-menu-in': {
      from: { opacity: 0, transform: isMobile ? 'translate(-50%, calc(-50% + 4px))' : 'translateY(4px)' },
      to: { opacity: 1, transform },
    },
  }
  const menuItemSx = (active: boolean, danger = false, disabled = false): SxProps<Theme> => ({
    height: itemHeight,
    px: 1.5,
    display: 'flex',
    alignItems: 'center',
    gap: 1,
    borderRadius: '6px',
    color: danger ? '#E24B4A' : '#d6dee8',
    fontSize: 13,
    opacity: disabled ? 0.4 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    bgcolor: active && !disabled ? 'rgba(255,255,255,0.08)' : 'transparent',
    '&:hover': disabled ? {} : { bgcolor: 'rgba(255,255,255,0.08)' },
  })

  const content = mode === 'root' ? (
    <>
      <Tooltip title={hasTargets ? '' : 'No other groups'} placement="right">
        <Box
          onMouseEnter={() => setActiveIndex(0)}
          onClick={() => { if (hasTargets) onModeChange('move') }}
          sx={menuItemSx(activeIndex === 0, false, !hasTargets)}
        >
          <ArrowRightIcon sx={{ fontSize: 16 }} />
          <Box sx={{ flex: 1 }}>Move to...</Box>
          <ArrowRightIcon sx={{ fontSize: 16, opacity: hasTargets ? 0.75 : 0.35 }} />
        </Box>
      </Tooltip>
      <Tooltip title={hasTargets ? '' : 'No other groups'} placement="right">
        <Box
          onMouseEnter={() => setActiveIndex(1)}
          onClick={() => { if (hasCrossTargets) onModeChange('moveTileset') }}
          sx={menuItemSx(activeIndex === 1, false, !hasCrossTargets)}
        >
          <ArrowRightIcon sx={{ fontSize: 16 }} />
          <Box sx={{ flex: 1 }}>Move to tileset...</Box>
          <ArrowRightIcon sx={{ fontSize: 16, opacity: hasCrossTargets ? 0.75 : 0.35 }} />
        </Box>
      </Tooltip>
      <Tooltip title={hasTargets ? '' : 'No other groups'} placement="right">
        <Box
          onMouseEnter={() => setActiveIndex(2)}
          onClick={() => { if (hasTargets) onModeChange('duplicate') }}
          sx={menuItemSx(activeIndex === 2, false, !hasTargets)}
        >
          <ContentCopyIcon sx={{ fontSize: 16 }} />
          <Box sx={{ flex: 1 }}>Duplicate to...</Box>
          <ArrowRightIcon sx={{ fontSize: 16, opacity: hasTargets ? 0.75 : 0.35 }} />
        </Box>
      </Tooltip>
      <Box sx={{ height: 1, bgcolor: 'rgba(255,255,255,0.08)', my: 0.5 }} />
      <Box onMouseEnter={() => setActiveIndex(3)} onClick={onRemove} sx={menuItemSx(activeIndex === 3, true)}>
        <DeleteIcon sx={{ fontSize: 16 }} />
        <Box>Remove from group</Box>
      </Box>
    </>
  ) : mode === 'moveTileset' ? (
    <>
      {crossTargets.map((target, index) => (
        <Box
          key={`${target.tileset.tilesetId}:${target.group.id}`}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => onMoveToTileset(target.tileset.tilesetId, target.group.id)}
          sx={menuItemSx(activeIndex === index)}
        >
          <ArrowRightIcon sx={{ fontSize: 16 }} />
          <Box>{target.tileset.tilesetName} / {target.group.name} ({target.group.width}x{target.group.height})</Box>
        </Box>
      ))}
    </>
  ) : (
    <>
      {targetGroups.map((target, index) => (
        <Box
          key={target.id}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => mode === 'move' ? onMove(target.id) : onDuplicate(target.id)}
          sx={menuItemSx(activeIndex === index)}
        >
          {mode === 'move' ? <ArrowRightIcon sx={{ fontSize: 16 }} /> : <ContentCopyIcon sx={{ fontSize: 16 }} />}
          <Box>{target.name} ({Number(target.metadata.width ?? 1)}x{Number(target.metadata.height ?? 1)})</Box>
        </Box>
      ))}
    </>
  )

  return createPortal(
    <Box ref={menuRef} sx={menuSx}>
      {content}
    </Box>,
    document.body,
  )
}
