import PresetPicker from './PresetPicker'
import { Box, IconButton, Tooltip } from '@mui/material'
import { useMemo, useState } from 'react'
import DeleteIcon from '@mui/icons-material/Delete'
import { FACINGS } from '../../model/spriteActions'
import { DirectionPicker } from './DirectionPicker'
import type { SpriteAction } from '../../model/spriteActions'
import type { SpriteDefinition, SpriteFrame, SpriteState } from '../types/sprite'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { stateGroups } from '../model/stateGroups'
import { StatesSidebar } from './StatesSidebar'
import { FramePicker } from './FramePicker'
import { StateDetail } from './StateDetail'
import { ActionEditor } from './action/ActionEditor'

type SpriteWorkspaceProps = {
  fileName?: string
  onSelectFile: (file: File) => void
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

export function SpriteWorkspace({
  fileName,
  onSelectFile,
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
}: SpriteWorkspaceProps) {
  const [adding, setAdding] = useState<'state' | 'action' | null>(null)
  const groups = stateGroups(states)
  const activeState = states.find((state) => state.id === activeStateId) ?? null
  const group = groups.find(group => group.members.some(state => state.id === activeStateId))
  const facing = FACINGS.find(side => group?.directions[side]?.id === activeStateId)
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
          existingNames={states.map(state => state.name)}
          onAdd={onAddStates} onAddAction={onAddAction} onClose={() => setAdding(null)}
        />
      ) : (
        <StatesSidebar
          fileName={fileName} onSelectFile={onSelectFile}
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
        onRemoveBlockedColor={onRemoveBlockedColor}
      />
      <StateDetail
        imageUrl={imageUrl}
        baseFrameWidth={baseFrameWidth}
        baseFrameHeight={baseFrameHeight}
        activeState={activeState}
        currentFrameIndex={currentFrameIndex}
        blockedColors={blockedColors}
        onRemoveFrame={onRemoveFrame}
        onUpdateFrame={onUpdateFrame}
        onCurrentFrameIndexChange={onCurrentFrameIndexChange}
      >
        {group && facing && activeState && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1 }}>
              <DirectionPicker
                selected={facing}
                status={side => {
                  const member = group.directions[side]
                  return !member ? 'missing' : validationErrors.has(member.id) ? 'invalid' : 'ready'
                }}
                onSelect={side => {
                  const member = group.directions[side]
                  if (member) onSetActiveState(member.id)
                }}
              />
            </Box>
            {group.members.length > 1 && !(states[0] === activeState && activeState.tag === 'idle') && (
              <Tooltip title={`Delete state ${activeState.name}`}>
                <IconButton size="small" onClick={() => onDeleteState(activeStateId)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )}
      </StateDetail>
      </>)}
    </Box>
  )
}
