import { Box, Tab, Tabs } from '@mui/material'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { ExtractedTile, TileType, Tileset } from '../../../model/types'
import type { GroupDraft, RenderRegion, TileOverride } from '../types'
import { AnimationTab } from './AnimationTab'
import { CollisionTab } from './CollisionTab'
import { DraftStatePicture } from './DraftStatePicture'
import type { PixelEditMode } from './PixelEditorCanvas'
import { PixelsTab } from './PixelsTab'
import { ReactionsTab } from './ReactionsTab'
import { StatesTabContent } from './StatesTabContent'
import { useAnimationFrames } from './useAnimationFrames'
import { useCollisionMask } from './useCollisionMask'

export type TileTab = 'pixels' | 'collision' | 'animation' | 'states' | 'reactions'

export function TileCollisionEditor({
  projectId,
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
  contactTags,
  sprites,
}: {
  projectId: number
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
  /** The tags of all item actions of the project, as suggestions. */
  contactTags: string[]
  /** All sprites of the project. */
  sprites: Tileset[]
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
  const collisionMask = useCollisionMask({ activeOverride, activeGroup, selectedTileId, effectiveType, effectiveSolid, tileWidth, tileHeight, onUpdateTileOverride })
  const animation = useAnimationFrames({ activeOverride, activeGroup, allTiles, selectedTile, selectedTileId, onUpdateTileOverride })
  const [activeEditorTab, setActiveEditorTab] = useState<TileTab>(initialTab)
  const [pixelEditMode, setPixelEditMode] = useState<PixelEditMode>('delete')
  // The chosen tab stays when the tile changes, but only object groups have states and reactions.
  const visibleTab = (activeEditorTab === 'states' || activeEditorTab === 'reactions') && !isObjectsGroup ? 'pixels' : activeEditorTab

  const cancelPick = useEffectEvent(onCancelPick)
  useEffect(() => () => cancelPick(), [visibleTab])

  if (!selectedTile || !activeGroup || selectedTileId == null) return null

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%', minWidth: 0, overflowX: 'clip' }}>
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
        {isObjectsGroup && <Tab value="reactions" label="Reactions" />}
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
          projectId={projectId}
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

      {visibleTab === 'reactions' ? (
        <ReactionsTab
          key={selectedTileId}
          settings={activeOverride}
          contactTags={contactTags}
          sprites={sprites}
          effectTarget={{ tile: selectedTile, tileWidth, tileHeight, settings: activeOverride }}
          pictureOf={(state) => <DraftStatePicture state={state} group={activeGroup} tiles={allTiles} tileWidth={tileWidth} tileHeight={tileHeight} />}
          onChange={(contactReactions) => onUpdateTileOverride(selectedTileId, activeGroup.id, { contactReactions })}
          onChangeDrops={(drops) => onUpdateTileOverride(selectedTileId, activeGroup.id, { drops })}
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
  )
}
