import {
  Alert,
  Box,
  Button,
  Typography,
} from '@mui/material'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../../components/dialogButtonStyles'
import { useEffect, useMemo, useReducer, useState } from 'react'
import type { Tileset } from '../../model/types'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import { type ItemLinks, type ItemLoss, itemLosses } from '../../model/itemLinks'
import { tilesetToSpriteDefinition } from '../../model/sprite'
import { makeAction } from '../model/actionDraft'
import { readSpriteDraft } from '../utils/spriteDefinition'
import { draftContent, initialDraft, spriteDraftReducer, spriteGrid, spriteRequest, uploadBlocker, uploadProblems, validateStates } from '../model/spriteDraft'
import { dataUrlLength, fileToDataUrl, useSpriteImage } from '../hooks/useSpriteImage'
import { DiscardChangesDialog } from './DiscardChangesDialog'
import { ItemLossDialog } from './ItemLossDialog'
import { StepIndicator } from './StepIndicator'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { useCreateTilesetMutation, useUpdateTilesetMutation } from '../../tilesets'
import PresetPicker from './PresetPicker'
import { UploadStep } from './steps/UploadStep'
import { StatesStep } from './steps/StatesStep'
import { ConfirmStep } from './steps/ConfirmStep'

type ImportSpriteDialogProps = {
  open: boolean
  projectId: number
  projectName: string
  editingSprite?: Tileset | null
  /** All sprites of the project. Their images can be used as held art. */
  sprites: Tileset[]
  /** The items that use this sprite. Null if it is not the one of the player. */
  itemLinks?: ItemLinks | null
  onClose: () => void
  onImported: (spriteId: number) => void
}

export function ImportSpriteDialog({
  open, projectId, projectName, editingSprite = null, sprites, itemLinks = null, onClose, onImported,
}: ImportSpriteDialogProps) {
  const isEditing = Boolean(editingSprite)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isAskingToDiscard, setIsAskingToDiscard] = useState(false)
  /** What items lose with this change. The user has to agree first. */
  const [losses, setLosses] = useState<ItemLoss[]>([])

  const [draft, dispatch] = useReducer(spriteDraftReducer, undefined, initialDraft)
  const { spriteName, baseFrameWidth, baseFrameHeight, states, activeStateId, actions, activeActionId,
    blockedColors, currentFrameIndexByState, frameIndexSnapshot } = draft
  const editingDraft = useMemo(
    () => open && editingSprite ? readSpriteDraft(editingSprite) : null,
    [open, editingSprite],
  )
  const heldSprites = useMemo(
    () => sprites.filter(({ id }) => id !== editingSprite?.id).map(tilesetToSpriteDefinition),
    [editingSprite, sprites],
  )
  const { file, chooseFile, imageUrl, imageSize, isLoading } = useSpriteImage(open, editingSprite, editingDraft, setError)
  const { columns, rows } = spriteGrid(draft, imageSize)
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single')
  const [pickerAnchorEl, setPickerAnchorEl] = useState<HTMLElement | null>(null)
  const [createTileset] = useCreateTilesetMutation()
  const [updateTileset] = useUpdateTilesetMutation()

  useEffect(() => {
    if (open && !editingSprite) return
    setSelectionMode('single')
    setPickerAnchorEl(null)
    setError(null)
    setIsAskingToDiscard(false)
    setLosses([])
    if (editingDraft && editingSprite) {
      setStep(1)
      dispatch({ type: 'load', name: editingSprite.name, draft: editingDraft })
    } else {
      setStep(0)
      setIsSaving(false)
      dispatch({ type: 'reset', draft: initialDraft() })
    }
  }, [editingDraft, editingSprite, open])

  const originalContent = useMemo(
    () => draftContent(editingDraft && editingSprite ? { ...editingDraft, spriteName: editingSprite.name } : initialDraft()),
    [editingDraft, editingSprite],
  )

  const handleClose = () => {
    // The response of a running save would otherwise reach the dialog that is open by then.
    if (isSaving) return
    if (file || draftContent(draft) !== originalContent) setIsAskingToDiscard(true)
    else onClose()
  }

  const problems = uploadProblems(draft, imageSize, file ? dataUrlLength(file) : imageUrl.length)
  const uploadStepBlocker = uploadBlocker(draft, !!file || isEditing, problems)
  const { validationErrors, blocker: statesStepBlocker } = useMemo(
    () => validateStates(states, actions, { baseFrameWidth, baseFrameHeight }, imageSize),
    [states, actions, baseFrameWidth, baseFrameHeight, imageSize],
  )

  // "Loading…" on the button explains itself.
  const blocker = step === 0 && !isLoading ? uploadStepBlocker : step === 1 ? statesStepBlocker : null

  const handleAdvanceFromStep1 = () => {
    if (uploadStepBlocker || !imageUrl) return
    setError(null)
    setStep(1)
  }

  const handleSave = async () => {
    if (!file && !editingSprite) {
      setError('Sprite PNG is missing.')
      return
    }
    try {
      setIsSaving(true)
      setError(null)
      const imageUrl = file ? await fileToDataUrl(file) : editingSprite?.imageUrl
      if (!imageUrl) {
        setError('Sprite PNG is missing.')
        return
      }

      const payload = spriteRequest(draft, imageUrl, imageSize)
      const sprite = editingSprite
        ? await updateTileset({ tilesetId: editingSprite.id, body: payload }).unwrap()
        : await createTileset({ projectId, body: payload }).unwrap()
      onImported(sprite.id)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : requestErrorMessage('Failed to save sprite.', reason))
    }
    finally { setIsSaving(false) }
  }

  const handleSaveClick = () => {
    const found = itemLinks && editingSprite ? itemLosses(itemLinks, tilesetToSpriteDefinition(editingSprite).actions, actions) : []
    setLosses(found)
    if (found.length === 0) void handleSave()
  }

  return (
    <AppDialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Edit sprite' : 'Import sprite'}
      titleAdornment={<StepIndicator step={step} />}
      height="min(860px, calc(100vh - 40px))"
      contentSx={{ p: 0, pt: '0 !important', overflow: 'hidden' }}
      actions={
        <>
          <Button onClick={handleClose} disabled={isSaving} sx={dialogCancelButtonSx}>Cancel</Button>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            {blocker && (
              <Typography role="status" sx={{ fontSize: 12, mr: 0.75, color: 'rgba(220,230,245,0.72)' }}>{blocker}</Typography>
            )}
            {step > 0 && (
              <Button onClick={() => setStep((s) => s - 1)} disabled={isSaving} sx={dialogSecondaryButtonSx}>Back</Button>
            )}
            {step === 0 && (
              <Button onClick={handleAdvanceFromStep1} disabled={uploadStepBlocker !== null || isLoading} sx={dialogPrimaryButtonSx}>
                {isLoading ? 'Loading…' : 'Next'}
              </Button>
            )}
            {step === 1 && (
              <Button onClick={() => { dispatch({ type: 'snapshot' }); setStep(2) }} disabled={statesStepBlocker !== null} sx={dialogPrimaryButtonSx}>
                Next
              </Button>
            )}
            {step === 2 && (
              <Button onClick={handleSaveClick} disabled={isSaving} sx={dialogPrimaryButtonSx}>
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
            )}
          </Box>
        </>
      }
    >
      {error && (
        <Box sx={{ px: 3, pt: 1.5, flexShrink: 0 }}>
          <Alert severity="error">{error}</Alert>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {step === 0 && (
          <UploadStep
            projectName={projectName} spriteName={spriteName} setSpriteName={(value) => dispatch({ type: 'change', fields: { spriteName: value } })}
            baseFrameWidth={baseFrameWidth} setBaseFrameWidth={(value) => dispatch({ type: 'change', fields: { baseFrameWidth: value } })}
            baseFrameHeight={baseFrameHeight} setBaseFrameHeight={(value) => dispatch({ type: 'change', fields: { baseFrameHeight: value } })}
            file={file} onChooseFile={chooseFile} imageUrl={imageUrl} problems={problems}
            imageNaturalWidth={imageSize.width} imageNaturalHeight={imageSize.height}
          />
        )}

        {step === 1 && imageUrl && (
          <StatesStep
            imageUrl={imageUrl} baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
            imageNaturalWidth={imageSize.width} imageNaturalHeight={imageSize.height}
            states={states} activeStateId={activeStateId} actions={actions} activeActionId={activeActionId} heldSprites={heldSprites} selectionMode={selectionMode}
            validationErrors={validationErrors} currentFrameIndex={currentFrameIndexByState[activeStateId] ?? 0} onSetActiveState={(id) => dispatch({ type: 'selectState', id })}
            onSetSelectionMode={setSelectionMode} onOpenPresetPicker={setPickerAnchorEl}
            onSelectAction={(id) => dispatch({ type: 'selectAction', id })} onDeleteAction={(id) => dispatch({ type: 'deleteAction', id })}
            onChangeAction={(action) => dispatch({ type: 'updateAction', action })}
            onDeleteState={(id) => dispatch({ type: 'deleteState', id })} onAddFrame={(id, frame) => dispatch({ type: 'addFrame', id, frame })}
            onRemoveFrame={(id, index) => dispatch({ type: 'removeFrame', id, index })} onUpdateFrame={(id, index, updates) => dispatch({ type: 'updateFrame', id, index, updates })}
            blockedColors={blockedColors} onAddBlockedColor={(color) => dispatch({ type: 'addColor', color })}
            onRemoveBlockedColor={(color) => dispatch({ type: 'removeColor', color })}
            onCurrentFrameIndexChange={(id, index) => dispatch({ type: 'selectFrame', id, index })}
          />
        )}

        {step === 2 && imageUrl && (
          <ConfirmStep
            spriteName={spriteName} baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
            columns={columns} rows={rows} states={states} actions={actions} heldSprites={heldSprites} imageUrl={imageUrl}
            blockedColors={blockedColors} frameIndexSnapshot={frameIndexSnapshot}
          />
        )}
      </Box>

      <PresetPicker
        anchorEl={pickerAnchorEl}
        existingNames={states.map(s => s.name)}
        onAdd={(states) => dispatch({ type: 'addStates', states })}
        onAddAction={(name) => dispatch({ type: 'addAction', action: makeAction(name) })}
        onClose={() => setPickerAnchorEl(null)}
      />
      <DiscardChangesDialog open={isAskingToDiscard} onKeep={() => setIsAskingToDiscard(false)} onDiscard={onClose} />
      <ItemLossDialog
        losses={losses}
        onKeep={() => setLosses([])}
        onSave={() => {
          setLosses([])
          void handleSave()
        }}
      />
    </AppDialog>
  )
}
