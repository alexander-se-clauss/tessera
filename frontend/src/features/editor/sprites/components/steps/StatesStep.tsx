import { Box } from '@mui/material'
import { useMemo } from 'react'
import type { SpriteAction } from '../../../model/spriteActions'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../../types/sprite'
import type { SelectionMode } from '../../hooks/useFrameSelection'
import { StatesSidebar } from '../StatesSidebar'
import { FramePicker } from '../FramePicker'
import { StateDetail } from '../StateDetail'
import { ActionEditor } from '../action/ActionEditor'

type StatesStepProps = {
  imageUrl: string
  baseFrameWidth: number
  baseFrameHeight: number
  imageNaturalWidth: number
  imageNaturalHeight: number
  states: SpriteState[]
  activeStateId: string
  actions: SpriteAction[]
  activeActionId: string | null
  /** The other sprites of the project, whose images can be held. */
  heldSprites: SpriteDefinition[]
  selectionMode: SelectionMode
  validationErrors: Map<string, string>
  blockedColors: string[]
  currentFrameIndex: number
  onSetActiveState: (id: string) => void
  onSetSelectionMode: (mode: SelectionMode) => void
  onOpenPresetPicker: (anchorEl: HTMLElement) => void
  onDeleteState: (id: string) => void
  onSelectAction: (id: string) => void
  onDeleteAction: (id: string) => void
  onChangeAction: (action: SpriteAction) => void
  onAddFrame: (stateId: string, frame: SpriteFrame) => void
  onRemoveFrame: (stateId: string, frameIndex: number) => void
  onUpdateFrame: (stateId: string, frameIndex: number, updates: Partial<SpriteFrame>) => void
  onAddBlockedColor: (color: string) => void
  onRemoveBlockedColor: (color: string) => void
  onCurrentFrameIndexChange: (stateId: string, index: number) => void
}

export function StatesStep({
  imageUrl,
  baseFrameWidth,
  baseFrameHeight,
  imageNaturalWidth,
  imageNaturalHeight,
  states,
  activeStateId,
  actions,
  activeActionId,
  heldSprites,
  selectionMode,
  validationErrors,
  blockedColors,
  currentFrameIndex,
  onSetActiveState,
  onSetSelectionMode,
  onOpenPresetPicker,
  onDeleteState,
  onSelectAction,
  onDeleteAction,
  onChangeAction,
  onAddFrame,
  onRemoveFrame,
  onUpdateFrame,
  onAddBlockedColor,
  onRemoveBlockedColor,
  onCurrentFrameIndexChange,
}: StatesStepProps) {
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const activeAction = actions.find((action) => action.id === activeActionId)
  const heldSpriteIds = useMemo(() => new Set(heldSprites.map(({ id }) => Number(id))), [heldSprites])

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          lg: '260px minmax(0, 1fr) 300px',
        },
        gap: 0,
        flex: 1,
        minHeight: 0,
        alignItems: 'stretch',
        overflow: 'hidden',
      }}
    >
      <StatesSidebar
        states={states}
        activeStateId={activeStateId}
        actions={actions}
        activeActionId={activeAction?.id ?? null}
        heldSpriteIds={heldSpriteIds}
        validationErrors={validationErrors}
        onSetActiveState={onSetActiveState}
        onOpenPresetPicker={onOpenPresetPicker}
        onDeleteState={onDeleteState}
        onSelectAction={onSelectAction}
        onDeleteAction={onDeleteAction}
      />
      {activeAction ? (
        <ActionEditor
          key={activeAction.id}
          action={activeAction}
          states={states}
          imageUrl={imageUrl}
          imageNaturalWidth={imageNaturalWidth}
          imageNaturalHeight={imageNaturalHeight}
          baseFrameWidth={baseFrameWidth}
          baseFrameHeight={baseFrameHeight}
          blockedColors={blockedColors}
          heldSprites={heldSprites}
          selectionMode={selectionMode}
          onSetSelectionMode={onSetSelectionMode}
          onAddBlockedColor={onAddBlockedColor}
          onRemoveBlockedColor={onRemoveBlockedColor}
          onChange={onChangeAction}
        />
      ) : (<>
      <FramePicker
        imageUrl={imageUrl}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        imageNaturalWidth={imageNaturalWidth}
        imageNaturalHeight={imageNaturalHeight}
        states={states}
        activeStateId={activeStateId}
        selectionMode={selectionMode}
        blockedColors={blockedColors}
        onSetSelectionMode={onSetSelectionMode}
        onAddFrame={onAddFrame}
        onRemoveFrame={onRemoveFrame}
        onAddBlockedColor={onAddBlockedColor}
      />
      <StateDetail
        imageUrl={imageUrl}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        activeState={activeState}
        currentFrameIndex={currentFrameIndex}
        blockedColors={blockedColors}
        onRemoveBlockedColor={onRemoveBlockedColor}
        onRemoveFrame={onRemoveFrame}
        onUpdateFrame={onUpdateFrame}
        onCurrentFrameIndexChange={onCurrentFrameIndexChange}
      />
      </>)}
    </Box>
  )
}
