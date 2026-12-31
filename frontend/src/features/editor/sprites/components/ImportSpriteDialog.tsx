import { SpriteWorkspace } from './SpriteWorkspace'
import {
  Box,
  Button,
  Typography,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material'
import { UploadImageButton } from '../../components/SourceImageInput'
import { SettingSelect, ShortLabel } from '../../components/actor-settings/SettingFields'
import { SpriteLabel } from '../../components/actor-settings/SpriteLabel'
import { toSpriteOptions } from '../../components/actor-settings/spriteOptions'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../../components/dialogButtonStyles'
import { useEffect, useMemo, useReducer, useState } from 'react'
import type { EnemyType, Tileset } from '../../model/types'
import { requestErrorMessage } from '../../model/requestErrorMessage'
import { attackLosses } from '../../model/enemyAttacks'
import { type ItemLinks, itemLosses } from '../../model/itemLinks'
import { type SpriteCategory, tilesetToSpriteDefinition } from '../../model/sprite'
import { makeAction } from '../model/actionDraft'
import { readSpriteDraft } from '../utils/spriteDefinition'
import { draftContent, initialDraft, spriteDraftReducer, imageProblem, spriteRequest, validateStates } from '../model/spriteDraft'
import { dataUrlLength, fileToDataUrl, useSpriteImage } from '../hooks/useSpriteImage'
import { DiscardChangesDialog } from '../../components/dialogs/DiscardChangesDialog'
import { ActionLossDialog, type SpriteLosses } from './ActionLossDialog'
import type { SelectionMode } from '../hooks/useFrameSelection'
import { useCreateTilesetMutation, useUpdateTilesetMutation } from '../../tilesets'

const NO_ENEMY_TYPES: EnemyType[] = []
const NO_LOSSES: SpriteLosses = { items: [], attacks: [] }

type ImportSpriteDialogProps = {
  open: boolean
  projectId: number
  editingSprite?: Tileset | null
  /** All sprites of the project. Their images can be used as held art. */
  sprites: Tileset[]
  /** The items that use this sprite. Null if it is not the one of the player. */
  itemLinks?: ItemLinks | null
  /** All enemy types of the project. */
  enemyTypes?: EnemyType[]
  onClose: () => void
  onImported: (spriteId: number) => void
}

export function ImportSpriteDialog({
  open, projectId, editingSprite = null, sprites, itemLinks = null, enemyTypes = NO_ENEMY_TYPES, onClose, onImported,
}: ImportSpriteDialogProps) {
  const isEditing = Boolean(editingSprite)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isAskingToDiscard, setIsAskingToDiscard] = useState(false)
  /** What items and enemies lose with this change. The user has to agree first. */
  const [losses, setLosses] = useState(NO_LOSSES)

  const [draft, dispatch] = useReducer(spriteDraftReducer, undefined, initialDraft)
  const { category, baseFrameWidth, baseFrameHeight, states, activeStateId, actions, activeActionId,
    blockedColors, currentFrameIndexByState } = draft
  const editingDraft = useMemo(
    () => open && editingSprite ? readSpriteDraft(editingSprite) : null,
    [open, editingSprite],
  )
  const heldSprites = useMemo(
    () => sprites.filter(({ id }) => id !== editingSprite?.id).map(tilesetToSpriteDefinition),
    [editingSprite, sprites],
  )
  const { file, chooseImage, imageUrl, imageSize, isLoading } = useSpriteImage(open, editingSprite, editingDraft, setError)
  const [customName, setCustomName] = useState<string | null>(null)
  const name = customName ?? file?.name.replace(/\.png$/i, '').trim() ?? ''
  const spriteName = editingSprite?.name ?? name.trim()
  const sheets = useMemo(() => {
    const seen = new Set<string>()
    return toSpriteOptions(sprites).filter(({ tileset: { imageUrl } }) => {
      if (!imageUrl || seen.has(imageUrl)) return false
      seen.add(imageUrl)
      return true
    })
  }, [sprites])
  const sheet = sheets.find(({ tileset }) => tileset.imageUrl === imageUrl)
  const problem = imageUrl ? imageProblem(spriteName, draft, imageSize, file ? dataUrlLength(file) : imageUrl.length) : null
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single')
  const [createTileset] = useCreateTilesetMutation()
  const [updateTileset] = useUpdateTilesetMutation()

  useEffect(() => {
    if (open && !editingSprite) return
    setCustomName(null)
    setSelectionMode('single')
    setError(null)
    setIsAskingToDiscard(false)
    setLosses(NO_LOSSES)
    if (editingDraft && editingSprite) {
      dispatch({ type: 'load', draft: editingDraft })
    } else {
      setIsSaving(false)
      dispatch({ type: 'reset', draft: initialDraft() })
    }
  }, [editingDraft, editingSprite, open])

  const originalContent = useMemo(
    () => draftContent(editingDraft ?? initialDraft()),
    [editingDraft],
  )

  const handleClose = () => {
    // The response of a running save would otherwise reach the dialog that is open by then.
    if (isSaving) return
    if (file || (!isEditing && (imageUrl || spriteName)) || draftContent(draft) !== originalContent) setIsAskingToDiscard(true)
    else onClose()
  }

  const { validationErrors, blocker } = useMemo(
    () => validateStates(states, actions, { baseFrameWidth, baseFrameHeight }, imageSize, category),
    [category, states, actions, baseFrameWidth, baseFrameHeight, imageSize],
  )

  const handleSave = async () => {
    try {
      setIsSaving(true)
      setError(null)
      const savedUrl = file ? await fileToDataUrl(file) : imageUrl
      if (!savedUrl) {
        setError('Sprite PNG is missing.')
        return
      }

      const payload = spriteRequest(draft, spriteName, savedUrl, imageSize)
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
    const before = editingSprite ? tilesetToSpriteDefinition(editingSprite).actions : []
    const found: SpriteLosses = {
      items: itemLinks ? itemLosses(itemLinks, before, actions) : [],
      attacks: attackLosses(enemyTypes.filter(({ spriteId }) => spriteId === editingSprite?.id), before, actions),
    }
    setLosses(found)
    if (found.items.length + found.attacks.length === 0) void handleSave()
  }

  return (
    <AppDialog
      open={open}
      onClose={handleClose}
      title={isEditing ? 'Edit sprite' : 'Import sprite'}
      paperSx={{ '&:focus': { outline: 'none' } }}
      error={error ?? problem}
      height="min(900px, calc(100vh - 40px))"
      contentSx={{ p: '0 !important', overflowX: 'auto', overflowY: 'hidden' }}
      actionsJustify="flex-end"
      actions={
        <>
          {imageUrl && !problem && !isLoading && blocker && (
            <Typography role="status" sx={{ fontSize: 12, mr: 'auto', color: 'rgba(220,230,245,0.72)' }}>{blocker}</Typography>
          )}
          <Button onClick={handleClose} disabled={isSaving} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button onClick={handleSaveClick} disabled={!imageUrl || !!problem || !!blocker || isLoading || isSaving} sx={dialogPrimaryButtonSx}>
            {isSaving ? 'Saving…' : isLoading ? 'Loading…' : 'Save'}
          </Button>
        </>
      }
    >
      <Box inert={isSaving} sx={{ flex: 1, minHeight: 0, minWidth: 1184, display: 'flex', flexDirection: 'column', p: 2 }}>
        <SpriteWorkspace
          imageControls={
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <UploadImageButton fileName={file?.name ?? editingSprite?.name} onSelectFile={chooseImage} fullWidth />
              {!isEditing && sheets.length > 0 && (
                <SettingSelect
                  label="Saved sheet" value={sheet?.id ?? ''}
                  onChange={id => {
                    const selected = sheets.find(sprite => sprite.id === Number(id))
                    if (selected) chooseImage(selected.tileset.imageUrl)
                  }}
                >
                  <MenuItem value="" disabled>Reuse sheet…</MenuItem>
                  {sheets.map(sprite => <MenuItem key={sprite.id} value={sprite.id}><SpriteLabel name={sprite.name} frame={sprite.previewFrame} /></MenuItem>)}
                </SettingSelect>
              )}
              {!isEditing && (
                <TextField
                  value={name}
                  onChange={event => setCustomName(event.target.value)}
                  slotProps={{
                    input: { startAdornment: <ShortLabel>Name</ShortLabel> },
                    htmlInput: { 'aria-label': 'Sprite name' },
                  }}
                  fullWidth
                />
              )}
              <ToggleButtonGroup
                exclusive fullWidth value={category} aria-label="Sprite category"
                onChange={(_event, value: SpriteCategory | null) => { if (value) dispatch({ type: 'setCategory', category: value }) }}
              >
                <ToggleButton value="character">Character</ToggleButton>
                <ToggleButton value="effect">Effect</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          }
          category={category} imageUrl={imageUrl} baseFrameWidth={baseFrameWidth} baseFrameHeight={baseFrameHeight}
          imageNaturalWidth={imageSize.width} imageNaturalHeight={imageSize.height}
          states={states} activeStateId={activeStateId} actions={actions} activeActionId={activeActionId} heldSprites={heldSprites} selectionMode={selectionMode}
          validationErrors={validationErrors} currentFrameIndex={currentFrameIndexByState[activeStateId] ?? 0} onSetActiveState={(id) => dispatch({ type: 'selectState', id })}
          onSetSelectionMode={setSelectionMode}
          onRenameState={(id, name) => dispatch({ type: 'renameState', id, name })}
          onAddStates={(states) => dispatch({ type: 'addStates', states })}
          onAddAction={(name) => dispatch({ type: 'addAction', action: makeAction(name) })}
          onSelectAction={(id) => dispatch({ type: 'selectAction', id })} onDeleteAction={(id) => dispatch({ type: 'deleteAction', id })}
          onChangeAction={(action) => dispatch({ type: 'updateAction', action })}
          onLinkState={(id, sourceId) => dispatch({ type: 'linkState', id, sourceId })} onUnlinkState={(id) => dispatch({ type: 'unlinkState', id })}
          onDeleteState={(id) => dispatch({ type: 'deleteState', id })} onAddFrame={(id, frame) => dispatch({ type: 'addFrame', id, frame })}
          onRemoveFrame={(id, index) => dispatch({ type: 'removeFrame', id, index })} onUpdateFrame={(id, index, updates) => dispatch({ type: 'updateFrame', id, index, updates })}
          blockedColors={blockedColors} onAddBlockedColor={(color) => dispatch({ type: 'addColor', color })}
          onRemoveBlockedColor={(color) => dispatch({ type: 'removeColor', color })}
          onCurrentFrameIndexChange={(id, index) => dispatch({ type: 'selectFrame', id, index })}
        />
      </Box>

      <DiscardChangesDialog subject="sprite" open={isAskingToDiscard} onKeep={() => setIsAskingToDiscard(false)} onDiscard={onClose} />
      <ActionLossDialog
        losses={losses}
        onKeep={() => setLosses(NO_LOSSES)}
        onSave={() => {
          setLosses(NO_LOSSES)
          void handleSave()
        }}
      />
    </AppDialog>
  )
}
