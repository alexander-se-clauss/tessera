import ErrorIcon from '@mui/icons-material/ErrorRounded'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import WarningIcon from '@mui/icons-material/WarningAmberRounded'
import { Box, Button, Tab, Tabs } from '@mui/material'
import { type ReactElement, useEffect, useMemo, useState } from 'react'
import type { Equipment } from '../../model/equipment'
import { isBroken, itemProblem } from '../../model/itemLinks'
import type { PlayerConfig, Tileset } from '../../model/types'
import type { SlotIndex } from '../../preview/engine/controls'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { ActionPreviewPanel } from './ActionPreviewPanel'
import { ItemsPanel } from './ItemsPanel'
import { MissingSprite } from './MissingSprite'
import { MovementPreviewStrip } from './MovementPreviewStrip'
import { collisionErrors, formToConfig } from './playerConfigForm'
import { changeActionSet } from './itemDraft'
import { draftProblems, draftToSetup, type PlayerSection, type PlayerSetup, setOwned, setSlot } from './playerDraft'
import { PlayerInspectorPanel } from './PlayerInspectorPanel'
import { toSpriteOption } from './playerPreviewFrames'
import { PlayerPreviewPanel } from './PlayerPreviewPanel'
import { StartingEquipmentPanel } from './StartingEquipmentPanel'
import { usePlayerDraft } from './usePlayerDraft'

const SECTIONS: ReadonlyArray<{ id: PlayerSection; label: string }> = [
  { id: 'character', label: 'Character' },
  { id: 'items', label: 'Items & Actions' },
  { id: 'equipment', label: 'Starting Equipment' },
]

/** What the dialog shows. It is not part of the draft. */
type View = { section: PlayerSection; itemId: string | null; slot: SlotIndex }
const initialView: View = { section: 'character', itemId: null, slot: 0 }

type ConfigurePlayerDialogProps = {
  open: boolean
  error: string | null
  sprites: Tileset[]
  /** Whether the sprites are loaded, so that an empty list means that there are none. */
  areSpritesLoaded: boolean
  /** Selected as soon as it is in the list. */
  importedSpriteId?: number
  currentConfig: PlayerConfig | null
  equipment: Equipment | null | undefined
  /** Whether the preview starts after saving. */
  startsPreview: boolean
  onImportSprite: () => void
  /** Opens the sprite above this dialog. */
  onEditSprite: (sprite: Tileset) => void
  onClose: () => void
  onSave: (setup: PlayerSetup) => void
}

export function ConfigurePlayerDialog({
  open,
  error,
  sprites,
  areSpritesLoaded,
  importedSpriteId,
  currentConfig,
  equipment,
  startsPreview,
  onImportSprite,
  onEditSprite,
  onClose,
  onSave,
}: ConfigurePlayerDialogProps) {
  const spriteOptions = useMemo(() => sprites.map(toSpriteOption), [sprites])
  const { draft, stored, changeForm, changeDraft, changeLoadout } = usePlayerDraft({ open, config: currentConfig, equipment, sprites: spriteOptions, importedSpriteId })
  const { form, loadout } = draft
  const { items } = draft.equipment
  const [showGrid, setShowGrid] = useState(true)
  const [view, setView] = useState(initialView)
  /** A new object for each attempt, so that the same field gets the focus again. */
  const [focusRequest, setFocusRequest] = useState<{ fieldId: string } | null>(null)

  useEffect(() => {
    if (open) setView(initialView)
  }, [open])

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.fieldId)?.focus()
  }, [focusRequest])

  const selectedSprite = spriteOptions.find(sprite => sprite.id === form.spriteId) ?? null
  const config = formToConfig(form, selectedSprite?.id ?? 0)
  const hasNoSprites = areSpritesLoaded && sprites.length === 0
  const problems = draftProblems(draft, stored, selectedSprite?.sprite ?? null)
  const selectedItem = items.find(({ id }) => id === view.itemId) ?? items[0] ?? null
  const spriteIds = new Set(spriteOptions.map(({ id }) => id))
  const hasBrokenItem = selectedSprite !== null && items.some((item) => isBroken(itemProblem(item, draft, selectedSprite.sprite.actions, spriteIds)))

  const save = () => {
    const [problem] = problems
    if (problem) {
      setView((current) => ({ ...current, section: problem.section, itemId: problem.itemId ?? current.itemId }))
      setFocusRequest({ fieldId: problem.fieldId })
    } else if (selectedSprite) {
      onSave(draftToSetup(draft, { id: selectedSprite.id, actions: selectedSprite.sprite.actions }, stored))
    }
  }

  const renderActionPreview = (itemId: string | null | undefined, emptyText: string, isEditable = false) => selectedSprite && (
    <ActionPreviewPanel
      key={itemId}
      item={items.find(({ id }) => id === itemId) ?? null}
      draft={draft}
      sprite={selectedSprite}
      sprites={spriteOptions}
      collisionBox={config.collisionBox}
      emptyText={emptyText}
      onEditSprite={() => onEditSprite(selectedSprite.tileset)}
      onChangeActionSet={isEditable ? (actionSetId, change) => changeDraft((current) => changeActionSet(current, actionSetId, change)) : undefined}
    />
  )

  const markOf = (section: PlayerSection): ReactElement | undefined => {
    if (problems.some((problem) => problem.section === section)) return <ErrorIcon titleAccess="Needs a correction" sx={{ fontSize: 16, color: 'error.main' }} />
    if (section === 'items' && hasBrokenItem) return <WarningIcon titleAccess="Needs a repair" sx={{ fontSize: 16, color: 'warning.main' }} />
    return undefined
  }

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Configure Player"
      maxWidth={false}
      paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', maxHeight: '90vh' }}
      contentSx={{ p: '0 !important', overflow: 'hidden' }}
      actionsJustify="flex-end"
      actions={
        <>
          <Button onClick={onClose} sx={dialogCancelButtonSx}>Cancel</Button>
          {!hasNoSprites && (
            <Button
              variant="contained"
              startIcon={startsPreview ? <PlayArrowIcon sx={{ fontSize: 16 }} /> : <SaveRoundedIcon sx={{ fontSize: 16 }} />}
              onClick={save}
              sx={dialogPrimaryButtonSx}
            >
              {startsPreview ? 'Save and Play' : 'Save Changes'}
            </Button>
          )}
        </>
      }
    >
      {hasNoSprites ? <MissingSprite hasLostSprite={currentConfig !== null} onImport={onImportSprite} /> : (
        <>
          <Tabs
            aria-label="Sections"
            value={view.section}
            onChange={(_event, section: PlayerSection) => setView((current) => ({ ...current, section }))}
            selectionFollowsFocus
            sx={{
              px: { xs: 1, sm: 3 }, minHeight: 36, flexShrink: 0,
              '& .MuiTab-root': { minHeight: 36, minWidth: 0, px: { xs: 1, sm: 1.5 }, textTransform: 'none', color: 'rgba(220,230,245,0.72)' },
              '& .MuiTab-root.Mui-selected': { color: '#5d9eff' },
              '& .MuiTab-root.Mui-focusVisible': { background: 'rgba(93,158,255,0.14)' },
            }}
          >
            {SECTIONS.map(({ id, label }) => (
              <Tab key={id} id={`player-tab-${id}`} aria-controls={view.section === id ? 'player-section' : undefined} value={id} label={label} icon={markOf(id)} iconPosition="end" />
            ))}
          </Tabs>
          {/* Both columns scroll on their own if they are side by side. Otherwise they scroll together. */}
          <Box
            role="tabpanel"
            id="player-section"
            aria-labelledby={`player-tab-${view.section}`}
            sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.38fr) minmax(380px, 0.92fr)' }, gridAutoRows: { xs: 'max-content', lg: 'minmax(0, 1fr)' }, minHeight: 0, overflowY: { xs: 'auto', lg: 'hidden' }, flex: 1 }}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, minHeight: 0, overflowY: { lg: 'auto' }, px: { xs: 2, sm: 4 }, py: 3 }}>
              {view.section === 'character' && (
                <>
                  <PlayerPreviewPanel
                    frame={selectedSprite?.previewFrame ?? null}
                    collisionBox={config.collisionBox}
                    showGrid={showGrid}
                    onToggleGrid={() => setShowGrid((prev) => !prev)}
                  />
                  <MovementPreviewStrip
                    frames={selectedSprite?.movementFrames ?? []}
                    speed={config.moveSpeed}
                  />
                </>
              )}
              {view.section === 'items' && renderActionPreview(selectedItem?.id, 'Without an item, the player only moves.', true)}
              {view.section === 'equipment' && renderActionPreview(loadout.startingSlots[view.slot], 'This slot is empty. Its button does nothing until an item is assigned.')}
            </Box>

            <Box sx={{ minHeight: 0, minWidth: 0, overflowY: { lg: 'auto' }, px: { xs: 2, sm: 4 }, py: 3, borderLeft: { xs: 0, lg: '1px solid rgba(255,255,255,0.07)' } }}>
              {view.section === 'character' ? (
                <PlayerInspectorPanel sprites={spriteOptions} form={form} errors={collisionErrors(form)} onChange={changeForm} />
              ) : !selectedSprite ? (
                <Button onClick={() => setView((current) => ({ ...current, section: 'character' }))} sx={dialogPrimaryButtonSx}>Choose a player sprite first</Button>
              ) : view.section === 'items' ? (
                <ItemsPanel
                  draft={draft}
                  selectedItem={selectedItem}
                  sprite={selectedSprite}
                  sprites={spriteOptions}
                  isAnimationInvalid={problems.some(({ section, itemId }) => section === 'items' && itemId === selectedItem?.id)}
                  onSelectItem={(itemId) => setView((current) => ({ ...current, itemId }))}
                  onChange={changeDraft}
                />
              ) : (
                <StartingEquipmentPanel
                  draft={draft}
                  slot={view.slot}
                  sprite={selectedSprite}
                  sprites={spriteOptions}
                  onSelectSlot={(slot) => setView((current) => ({ ...current, slot }))}
                  onSetSlot={(slot, itemId) => changeLoadout((current) => setSlot(current, slot, itemId))}
                  onSetOwned={(itemId, isOwned) => changeLoadout((current) => setOwned(current, itemId, isOwned))}
                  onShowItem={(itemId) => setView((current) => ({ ...current, section: 'items', itemId }))}
                  onShowItems={() => setView((current) => ({ ...current, section: 'items' }))}
                />
              )}
            </Box>
          </Box>
        </>
      )}
    </AppDialog>
  )
}
