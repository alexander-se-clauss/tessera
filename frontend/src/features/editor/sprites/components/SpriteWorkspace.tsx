import PresetPicker from './PresetPicker'
import { Box } from '@mui/material'
import { useMemo, useState } from 'react'
import { FACINGS, oppositeSide } from '../../model/spriteActions'
import { DirectionPicker } from './DirectionPicker'
import type { SpriteAction } from '../../model/spriteActions'
import type { SpritePart } from '../../model/spritePlacement'
import { usePartSelection } from '../hooks/usePartSelection'
import { SingleFramePicker, SpriteFramePicker } from './SingleFramePicker'
import type { SpriteCategory, SpriteDefinition, SpriteFrame, SpriteState } from '../types/sprite'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { mirrorSource, shownFrames } from '../../model/stateMirror'
import { facingLabel } from '../model/actionDraft'
import { linkableState, stateGroups } from '../model/stateGroups'
import { StatesSidebar } from './StatesSidebar'
import { FramePicker } from './FramePicker'
import { RenameState } from './RenameState'
import { StateDetail } from './StateDetail'
import { ActionEditor } from './action/ActionEditor'
import { LinkedHint, MirrorButton, MirroredSide } from './inspector/MirrorLink'

type SpriteWorkspaceProps = {
  imageControls: React.ReactNode
  category: SpriteCategory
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
  onAddStates: (states: SpriteState[]) => void
  onAddAction: (name: string) => void
  onRenameState: (id: string, name: string) => void
  onDeleteState: (id: string) => void
  onLinkState: (id: string, sourceId: string) => void
  onUnlinkState: (id: string) => void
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

export function SpriteWorkspace({
  imageControls,
  category,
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
  onAddStates,
  onAddAction,
  onRenameState,
  onDeleteState,
  onLinkState,
  onUnlinkState,
  onSelectAction,
  onDeleteAction,
  onChangeAction,
  onAddFrame,
  onRemoveFrame,
  onUpdateFrame,
  onAddBlockedColor,
  onRemoveBlockedColor,
  onCurrentFrameIndexChange,
}: SpriteWorkspaceProps) {
  const [adding, setAdding] = useState<'state' | 'action' | null>(null)
  const groups = stateGroups(states)
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const group = groups.find(group => group.members.some(state => state.id === activeStateId))
  const facing = FACINGS.find(side => group?.directions[side]?.id === activeStateId)
  const frames = useMemo(() => (activeState ? shownFrames(states, activeState, { width: baseFrameWidth, height: baseFrameHeight }) : []), [activeState, baseFrameHeight, baseFrameWidth, states])
  const selectedFrameIndex = Math.max(0, Math.min(currentFrameIndex, (activeState?.frames.length ?? 0) - 1))
  const selectedFrame = activeState?.frames[selectedFrameIndex]
  /** The state whose parts are edited. Another state starts with its frames. */
  const [partsOf, setPartsOf] = useState<string | null>(null)
  const isEditingParts = !!selectedFrame && partsOf === activeStateId
  const parts = selectedFrame?.parts ?? []
  const partSelection = usePartSelection(parts, `${activeStateId} ${selectedFrameIndex}`)
  const { part, sheetId } = partSelection
  const changeParts = (next: SpritePart[]) => onUpdateFrame(activeStateId, selectedFrameIndex, { parts: next.length > 0 ? next : undefined })
  const pickPart = (frame: SpriteFrame) => changeParts(partSelection.withPicture(frame))
  const removePart = () => {
    changeParts(parts.toSpliced(partSelection.index, 1))
    partSelection.select(partSelection.index - 1)
  }
  const linkedState = states.find(({ id }) => id === activeState?.mirrorOf)
  const linkable = group && facing ? linkableState(group, facing) : null
  /** The name of the side. A state from before the links can have a name without the usual ending. */
  const sideName = (state: SpriteState) => {
    const side = facing && oppositeSide(facing)
    return side && group?.directions[side]?.id === state.id ? side : state.name
  }
  const canDeleteDirection = !!group && group.members.length > 1 && !(category === 'character' && states[0] === activeState && activeState?.tag === 'idle')
  const activeAction = actions.find((action) => action.id === activeActionId)
  const heldSpriteIds = useMemo(() => new Set(heldSprites.map(({ id }) => Number(id))), [heldSprites])

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'clamp(280px, 22vw, 320px) minmax(0, 1fr) 344px',
        gridTemplateRows: 'minmax(0, 1fr)',
        gap: 2,
        flex: 1,
        minHeight: 0,
        alignItems: 'stretch',
        overflow: 'hidden',
      }}
    >
      {adding ? (
        <PresetPicker
          kind={adding}
          category={category}
          existingNames={states.map(state => state.name)}
          onAdd={onAddStates} onAddAction={onAddAction} onClose={() => setAdding(null)}
        />
      ) : (
        <StatesSidebar
          imageControls={imageControls}
          category={category}
          groups={groups}
          activeStateId={activeStateId}
          actions={actions}
          activeActionId={activeAction?.id ?? null}
          heldSpriteIds={heldSpriteIds}
          validationErrors={validationErrors}
          onSetActiveState={onSetActiveState}
          onAdd={setAdding}
          onDeleteState={onDeleteState}
          onSelectAction={onSelectAction}
          onDeleteAction={onDeleteAction}
        />
      )}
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
      {activeState && activeState.mirrorOf !== undefined ? (
        <Box sx={{ minWidth: 0, display: 'flex' }}>
          <MirroredSide
            side={facing ? facingLabel(facing) : activeState.name} source={linkedState ? sideName(linkedState) : null}
            onEditSource={() => { if (linkedState) onSetActiveState(linkedState.id) }}
            onUnlink={() => onUnlinkState(activeState.id)}
          />
        </Box>
      ) : isEditingParts && sheetId !== null ? (
        <SpriteFramePicker
          key={sheetId} sprite={heldSprites.find(({ id }) => Number(id) === sheetId)}
          frame={part?.spriteId === sheetId ? part.frame : null} onPick={pickPart} onClear={removePart}
          selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode}
        />
      ) : isEditingParts ? (
        <SingleFramePicker
          key="parts" frame={part?.spriteId === null ? part.frame : null} onPick={pickPart} onClear={removePart}
          imageUrl={imageUrl} imageNaturalWidth={imageNaturalWidth} imageNaturalHeight={imageNaturalHeight}
          baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
          selectionMode={selectionMode} onSetSelectionMode={onSetSelectionMode} blockedColors={blockedColors} onAddBlockedColor={onAddBlockedColor} onRemoveBlockedColor={onRemoveBlockedColor}
        />
      ) : <FramePicker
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
        onRemoveBlockedColor={onRemoveBlockedColor}
      />}
      <StateDetail
        renameControl={activeState && <RenameState key={activeState.id} state={activeState} states={states} isFixed={category === 'character' && activeState.name === 'idle'} onRename={onRenameState} />}
        frames={frames}
        mirrorControls={activeState && linkable ? (
          <MirrorButton
            key={activeState.id} source={sideName(linkable)} ownCount={activeState.frames.length} itemName="frame"
            onLink={() => onLinkState(activeState.id, linkable.id)}
          />
        ) : linkedState && <LinkedHint source={sideName(linkedState)} />}
        onDeleteDirection={canDeleteDirection ? () => onDeleteState(activeStateId) : undefined}
        imageUrl={imageUrl}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        activeState={activeState}
        currentFrameIndex={currentFrameIndex}
        blockedColors={blockedColors}
        heldSprites={heldSprites}
        isEditingParts={isEditingParts}
        onEditParts={(isEditing) => setPartsOf(isEditing ? activeStateId : null)}
        partSelection={partSelection}
        onRemoveFrame={onRemoveFrame}
        onAddFrame={onAddFrame}
        onUpdateFrame={onUpdateFrame}
        onCurrentFrameIndexChange={onCurrentFrameIndexChange}
      >
        {group && facing && (
          <DirectionPicker
            selected={facing}
            status={side => {
              const member = group.directions[side]
              return !member ? 'missing' : validationErrors.has(member.id) ? 'invalid' : mirrorSource(states, member) ? 'linked' : 'ready'
            }}
            onSelect={side => {
              const member = group.directions[side]
              if (member) onSetActiveState(member.id)
            }}
          />
        )}
      </StateDetail>
      </>)}
    </Box>
  )
}
