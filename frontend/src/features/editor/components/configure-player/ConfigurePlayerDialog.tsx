import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Tab, Tabs } from '@mui/material'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { Equipment } from '../../model/equipment'
import { isBroken, itemProblem } from '../../model/itemLinks'
import type { PlayerConfig, Tileset } from '../../model/types'
import type { SlotIndex } from '../../preview/engine/controls'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { ProblemMark } from '../ProblemMark'
import { ItemsPanel } from './ItemsPanel'
import { MissingSprite } from '../actor-settings/MissingSprite'
import { MovementPreviewStrip } from './MovementPreviewStrip'
import { collisionBoxToForm } from '../actor-settings/actorForm'
import { formToConfig } from './playerConfigForm'
import { panelSx, previewColumnSx } from '../actor-settings/panelStyles'
import { draftProblems, draftToSetup, type InspectorGroupId, type PlayerSection, type PlayerSetup, setOwned, setSlot } from './playerDraft'
import { PlayerInspectorPanel } from './PlayerInspectorPanel'
import { toSpriteOption } from '../actor-settings/spriteOptions'
import { ActorPreviewPanel } from '../actor-settings/ActorPreviewPanel'
import { StartingEquipmentPanel } from './StartingEquipmentPanel'
import { useGroups } from '../actor-settings/useGroups'
import { usePlayerDraft } from './usePlayerDraft'

const SECTIONS: ReadonlyArray<{ id: PlayerSection; label: string }> = [
  { id: 'character', label: 'Character' },
  { id: 'items', label: 'Items & Actions' },
  { id: 'equipment', label: 'Starting Equipment' },
]

/** What the dialog shows. It is not part of the draft. */
type View = { section: PlayerSection; itemId: string | null; slot: SlotIndex }
const COLUMNS = { left: 'clamp(176px, 18vw, 232px)', right: 'clamp(288px, 28vw, 340px)' }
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
  const { form } = draft
  const { items } = draft.equipment
  const [showGrid, setShowGrid] = useState(true)
  const [view, setView] = useState(initialView)
  const { groups, openGroup, openAll } = useGroups<InspectorGroupId>()
  /** A new object for each attempt, so that the same field gets the focus again. */
  const [focusRequest, setFocusRequest] = useState<{ fieldId: string } | null>(null)

  const reset = useEffectEvent(() => {
    setView(initialView)
    openAll()
  })
  useEffect(() => {
    if (open) reset()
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
      if (problem.group) openGroup(problem.group)
      setFocusRequest({ fieldId: problem.fieldId })
    } else if (selectedSprite) {
      onSave(draftToSetup(draft, { id: selectedSprite.id, actions: selectedSprite.sprite.actions }, stored))
    }
  }

  const markOf = (section: PlayerSection) => {
    if (problems.some((problem) => problem.section === section)) return <ProblemMark problem="correction" />
    return section === 'items' && hasBrokenItem ? <ProblemMark problem="repair" /> : undefined
  }

  return (
    <AppDialog
      open={open}
      onClose={onClose}
      error={error}
      title="Configure Player"
      maxWidth={false}
      paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', height: hasNoSprites ? undefined : 'min(720px, 90vh)', maxHeight: '90vh' }}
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
      {hasNoSprites ? <MissingSprite title="The player needs a sprite" hasLostSprite={currentConfig !== null} onImport={onImportSprite} /> : (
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
          {/* Each panel scrolls on its own if they are side by side. Otherwise they scroll together. */}
          <Box
            role="tabpanel"
            id="player-section"
            aria-labelledby={`player-tab-${view.section}`}
            sx={{
              display: 'grid', gap: 2, flex: 1, minHeight: 0, px: { xs: 2, sm: 3 }, pt: 1.5, pb: 1, overflowY: { xs: 'auto', md: 'hidden' },
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: `${view.section === 'character' || !selectedSprite ? '' : COLUMNS.left} minmax(0, 1fr) ${COLUMNS.right}` },
              gridAutoRows: { xs: 'max-content', md: 'minmax(0, 1fr)' },
            }}
          >
            {view.section === 'character' ? (
              <>
                <Box sx={{ ...previewColumnSx, gap: 1.5 }}>
                  <ActorPreviewPanel
                    frame={selectedSprite?.previewFrame ?? null}
                    collisionBox={config.collisionBox}
                    showGrid={showGrid}
                    onToggleGrid={() => setShowGrid((prev) => !prev)}
                    onResizeBox={(box) => changeForm(collisionBoxToForm(box))}
                  />
                  <MovementPreviewStrip frames={selectedSprite?.movementFrames ?? []} />
                </Box>
                <PlayerInspectorPanel sprites={spriteOptions} form={form} groups={groups} onChange={changeForm} />
              </>
            ) : !selectedSprite ? (
              <Box sx={{ ...panelSx, gridColumn: '1 / -1', alignItems: 'center', justifyContent: 'center' }}>
                <Button onClick={() => setView((current) => ({ ...current, section: 'character' }))} sx={dialogPrimaryButtonSx}>Choose a player sprite first</Button>
              </Box>
            ) : view.section === 'items' ? (
              <ItemsPanel
                draft={draft}
                selectedItem={selectedItem}
                sprite={selectedSprite}
                sprites={spriteOptions}
                collisionBox={config.collisionBox}
                isAnimationInvalid={problems.some(({ section, itemId }) => section === 'items' && itemId === selectedItem?.id)}
                groups={groups}
                onSelectItem={(itemId) => setView((current) => ({ ...current, itemId }))}
                onChange={changeDraft}
                onEditSprite={() => onEditSprite(selectedSprite.tileset)}
              />
            ) : (
              <StartingEquipmentPanel
                draft={draft}
                slot={view.slot}
                sprite={selectedSprite}
                sprites={spriteOptions}
                collisionBox={config.collisionBox}
                onSelectSlot={(slot) => setView((current) => ({ ...current, slot }))}
                onSetSlot={(slot, itemId) => changeLoadout((current) => setSlot(current, slot, itemId))}
                onSetOwned={(itemId, isOwned) => changeLoadout((current) => setOwned(current, itemId, isOwned))}
                onShowItem={(itemId) => setView((current) => ({ ...current, section: 'items', itemId }))}
                onShowItems={() => setView((current) => ({ ...current, section: 'items' }))}
                onEditSprite={() => onEditSprite(selectedSprite.tileset)}
              />
            )}
          </Box>
        </>
      )}
    </AppDialog>
  )
}
