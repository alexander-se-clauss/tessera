import { Box, Tab, Tabs, Typography } from '@mui/material'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { ExtractedTile, TileType } from '../../../model/types'
import type { GroupDraft, RenderRegion, TileOverride } from '../types'
import { EmptySurface } from './EmptySurface'
import { AnimationTab } from './AnimationTab'
import { CollisionTab } from './CollisionTab'
import type { PixelEditMode } from './PixelEditorCanvas'
import { PixelsTab } from './PixelsTab'
import { StatesTabContent } from './StatesTabContent'
import { useAnimationFrames } from './useAnimationFrames'
import { useCollisionMask } from './useCollisionMask'

export type TileTab = 'pixels' | 'collision' | 'animation' | 'states'

export function TileCollisionEditor({
  initialTab,
  selectedTile,
  selectedTileId,
  allTiles,
  activeGroup,
  tileWidth,
  tileHeight,
  effectiveType,
  effectiveSolid,
  isPickingAnimationFrame,
  onToggleAnimationFramePick,
  renderRegion,
  onUpdateTileOverride,
  stateSpritePickerIdx,
  onToggleStateSpritePick,
  onCancelPick,
}: {
  initialTab: TileTab
  selectedTile: ExtractedTile | null
  selectedTileId: number | null
  allTiles: ExtractedTile[]
  activeGroup: GroupDraft | null
  tileWidth: number
  tileHeight: number
  effectiveType: TileType
  effectiveSolid: boolean
  isPickingAnimationFrame: boolean
  onToggleAnimationFramePick: () => void
  renderRegion: RenderRegion
  onUpdateTileOverride: (tileId: number, groupId: string, updates: Partial<TileOverride>) => void
  stateSpritePickerIdx: number | null
  onToggleStateSpritePick: (stateIdx: number) => void
  onCancelPick: () => void
}) {
  const activeOverride = useMemo(
    () =>
      selectedTileId != null && activeGroup
        ? ((((activeGroup.metadata.tileOverrides ?? {}) as Record<string, TileOverride>)[String(selectedTileId)] ?? {}) as TileOverride)
        : {},
    [activeGroup, selectedTileId],
  )

  const objectKind = activeOverride.objectKind ?? 'object'
  const isObjectsGroup = effectiveType === 'object' || String(activeGroup?.metadata.tileType) === 'object'

  // Called here and not in the tabs, so that their state survives a change of the tab.
  const collisionMask = useCollisionMask({ activeOverride, activeGroup, selectedTileId, effectiveType, effectiveSolid, onUpdateTileOverride })
  const animation = useAnimationFrames({ activeOverride, activeGroup, allTiles, selectedTile, selectedTileId, onUpdateTileOverride })
  const [activeEditorTab, setActiveEditorTab] = useState<TileTab>(initialTab)
  const [pixelEditMode, setPixelEditMode] = useState<PixelEditMode>('delete')
  // The chosen tab stays when the tile changes, but only object groups have states.
  const visibleTab = activeEditorTab === 'states' && !isObjectsGroup ? 'pixels' : activeEditorTab

  const cancelPick = useEffectEvent(onCancelPick)
  useEffect(() => () => cancelPick(), [visibleTab])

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
            value={visibleTab}
            onChange={(_, value) => setActiveEditorTab(value as TileTab)}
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

          {visibleTab === 'collision' ? (
            <CollisionTab
              selectedTile={selectedTile}
              selectedTileId={selectedTileId}
              activeGroup={activeGroup}
              activeOverride={activeOverride}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              effectiveType={effectiveType}
              isObjectsGroup={isObjectsGroup}
              collisionMask={collisionMask}
              onUpdateTileOverride={onUpdateTileOverride}
            />
          ) : null}

          {visibleTab === 'animation' ? (
            <AnimationTab
              allTiles={allTiles}
              selectedTileId={selectedTileId}
              activeGroup={activeGroup}
              activeOverride={activeOverride}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              animation={animation}
              isPickingAnimationFrame={isPickingAnimationFrame}
              onToggleAnimationFramePick={onToggleAnimationFramePick}
              renderRegion={renderRegion}
              onUpdateTileOverride={onUpdateTileOverride}
            />
          ) : null}

          {visibleTab === 'states' ? (
            <StatesTabContent
              activeGroup={activeGroup}
              selectedTile={selectedTile}
              defaultCollision={effectiveSolid ? 'solid' : 'passable'}
              objectKind={objectKind}
              allTiles={allTiles}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              renderRegion={renderRegion}
              onUpdateTileOverride={onUpdateTileOverride}
              stateSpritePickerIdx={stateSpritePickerIdx}
              onToggleStateSpritePick={onToggleStateSpritePick}
            />
          ) : null}

          {visibleTab === 'pixels' ? (
            <PixelsTab
              selectedTile={selectedTile}
              selectedTileId={selectedTileId}
              activeGroup={activeGroup}
              activeOverride={activeOverride}
              tileWidth={tileWidth}
              tileHeight={tileHeight}
              pixelEditMode={pixelEditMode}
              setPixelEditMode={setPixelEditMode}
              renderRegion={renderRegion}
              onUpdateTileOverride={onUpdateTileOverride}
            />
          ) : null}
        </Box>
      )}
    </Box>
  )
}
