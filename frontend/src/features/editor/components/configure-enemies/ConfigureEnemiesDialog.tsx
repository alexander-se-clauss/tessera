import AddIcon from '@mui/icons-material/Add'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Typography } from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { useCreateEnemyTypeMutation, useDeleteEnemyTypeMutation, useListEnemyTypesQuery, useUpdateEnemyTypeMutation } from '../../api/editorApi'
import type { SoundProject } from '../../audio'
import { useDialogAction } from '../../hooks/useDialogAction'
import { attackProblem } from '../../model/enemyAttacks'
import type { EnemyAttack, Tileset } from '../../model/types'
import { collisionBoxToForm, formToCollisionBox } from '../actor-settings/actorForm'
import { MissingSprite } from '../actor-settings/MissingSprite'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import { SectionTabs } from '../actor-settings/SectionTabs'
import { selectableSprites, toSpriteOptions } from '../actor-settings/spriteOptions'
import { useGroups } from '../actor-settings/useGroups'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { DiscardChangesDialog } from '../dialogs/DiscardChangesDialog'
import { ProblemMark } from '../ProblemMark'
import { type AttackSelection, AttacksPanel } from './AttacksPanel'
import { duplicateEnemy, type EnemyDraft, type EnemyForm, type EnemyGroupId, type EnemySection, enemyToDraft, firstProblem, formToRequest, hasUnsavedChanges, newEnemy } from './enemyDraft'
import { EnemyInspectorPanel } from './EnemyInspectorPanel'
import { EnemyList } from './EnemyList'
import { EnemyPreviewPanel } from './EnemyPreviewPanel'

type ConfigureEnemiesDialogProps = {
  open: boolean
  project: SoundProject
  sprites: Tileset[]
  /** Whether the sprites are loaded, so that an empty list means that there are none. */
  areSpritesLoaded: boolean
  /** Shown first. Without it, the first one of the list. */
  enemyTypeId?: string
  /** New enemies start with it. */
  importedSpriteId?: number
  /** The tags of the items of the project. */
  contactTags?: string[]
  onImportSprite: () => void
  /** Opens the sprite above this dialog. */
  onEditSprite: (sprite: Tileset) => void
  onClose: () => void
}

const CLOSED_AT_FIRST: EnemyGroupId[] = ['drops', 'sounds']
const NO_TAGS: string[] = []

const SECTIONS: ReadonlyArray<{ id: EnemySection; label: string }> = [
  { id: 'character', label: 'Character' },
  { id: 'attacks', label: 'Attacks' },
]
const FIRST_ATTACK: AttackSelection = { attackId: null, entryIndex: 0 }

/** Creates and changes the enemy types of the project. One of them is edited at a time, until it is saved. */
export function ConfigureEnemiesDialog({ open, project, sprites, areSpritesLoaded, enemyTypeId, importedSpriteId, contactTags = NO_TAGS, onImportSprite, onEditSprite, onClose }: ConfigureEnemiesDialogProps) {
  const projectId = project.id
  const query = useListEnemyTypesQuery(projectId, { skip: !open })
  const [createEnemyType] = useCreateEnemyTypeMutation()
  const [updateEnemyType] = useUpdateEnemyTypeMutation()
  const [deleteEnemyType] = useDeleteEnemyTypeMutation()
  const spriteOptions = useMemo(() => toSpriteOptions(sprites), [sprites])

  const characters = useMemo(() => selectableSprites(spriteOptions, 'character'), [spriteOptions])

  /** Null until the user selects or changes something. */
  const [edited, setEdited] = useState<EnemyDraft | null>(null)
  /** The list still has it until it is loaded again. */
  const [deletedId, setDeletedId] = useState<string | null>(null)
  /** What the user wanted to do while there were unsaved changes. */
  const [interrupted, setInterrupted] = useState<{ proceed: () => void } | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { groups, openGroup, reset: resetGroups } = useGroups<EnemyGroupId>(CLOSED_AT_FIRST)
  const [section, setSection] = useState<EnemySection>('character')
  const [attackSelection, setAttackSelection] = useState(FIRST_ATTACK)
  /** A new object for each attempt, so that the same field gets the focus again. */
  const [focusRequest, setFocusRequest] = useState<{ fieldId: string } | null>(null)
  /** Kept while the dialog closes, so that it does not switch to another enemy. */
  const [initialId, setInitialId] = useState(enemyTypeId)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setInterrupted(null)
    if (open) {
      setEdited(null)
      setInitialId(enemyTypeId)
      setSection('character')
      setAttackSelection(FIRST_ATTACK)
      resetGroups()
    }
  }

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.fieldId)?.focus()
  }, [focusRequest])

  const enemyTypes = (query.data ?? []).filter(({ id }) => id !== deletedId)
  const initialType = enemyTypes.find(({ id }) => id === initialId) ?? enemyTypes[0]
  const draft = edited ?? (initialType ? enemyToDraft(initialType) : null)
  const isUnsaved = draft !== null && hasUnsavedChanges(draft)
  const selectedSprite = spriteOptions.find(({ id }) => id === draft?.form.spriteId) ?? null
  const spriteActions = useMemo(() => new Map(spriteOptions.map(({ id, sprite }) => [id, sprite.actions])), [spriteOptions])
  const problem = draft && firstProblem(draft, spriteActions)
  const hasNoSprites = areSpritesLoaded && characters.length === 0
  const isReady = areSpritesLoaded && query.data !== undefined

  // An error is shown until the next attempt of either action, or until another enemy is selected.
  const errorScope = `${open} ${draft?.key} ${attempt}`
  const saveAction = useDialogAction(errorScope, 'Could not save the enemy.')
  const deleteAction = useDialogAction(errorScope, 'Could not delete the enemy.')

  const frameOf = (spriteId: number | '') => spriteOptions.find(({ id }) => id === spriteId)?.previewFrame ?? null
  /** Whether an attack lost something that it uses. A missing sprite is shown on its own. */
  const isBroken = (spriteId: number | '', attacks: EnemyAttack[] | null) => {
    const actions = spriteId === '' ? undefined : spriteActions.get(spriteId)
    return actions !== undefined && (attacks ?? []).some((attack) => attackProblem(attack, actions, new Set(spriteActions.keys())) !== null)
  }
  const rowOfDraft = ({ key, form }: EnemyDraft) => ({ key, name: form.name, frame: frameOf(form.spriteId), isUnsaved, isBroken: isBroken(form.spriteId, form.attacks) })
  const rows = enemyTypes.map(({ id, name, spriteId, config }) => (
    draft?.id === id ? rowOfDraft(draft) : { key: id, name, frame: frameOf(spriteId), isUnsaved: false, isBroken: isBroken(spriteId, config.attacks) }
  ))
  // A new one is not in the list until it is loaded again.
  if (draft && !enemyTypes.some(({ id }) => id === draft.id)) rows.push(rowOfDraft(draft))

  const markOf = (id: EnemySection) => {
    if (id !== 'attacks' || !draft) return undefined
    if (problem?.section === id) return <ProblemMark problem="correction" />
    return isBroken(draft.form.spriteId, draft.form.attacks) ? <ProblemMark problem="repair" /> : undefined
  }

  /** Asks first if the changes would be lost. */
  const leaveDraft = (proceed: () => void) => {
    if (isUnsaved) setInterrupted({ proceed })
    else proceed()
  }
  const change = (changes: Partial<EnemyForm>) => {
    if (draft) setEdited({ ...draft, form: { ...draft.form, ...changes } })
  }
  const editSprite = () => { if (selectedSprite) onEditSprite(selectedSprite.tileset) }
  const create = () => leaveDraft(() => {
    const sprite = characters.find(({ id }) => id === importedSpriteId) ?? characters[0]
    setEdited(newEnemy(enemyTypes, sprite?.id ?? ''))
  })
  const select = (key: string) => {
    const enemyType = enemyTypes.find(({ id }) => id === key)
    if (enemyType && draft?.id !== key) leaveDraft(() => setEdited(enemyToDraft(enemyType)))
  }

  const save = async () => {
    if (!draft || isBusy) return
    if (problem) {
      setSection(problem.section)
      if (problem.link) setAttackSelection(problem.link)
      if (problem.group) openGroup(problem.group)
      setFocusRequest({ fieldId: problem.fieldId })
      return
    }
    setIsBusy(true)
    setAttempt(attempt + 1)
    await saveAction.run(async () => {
      const { key, id, form } = draft
      const body = formToRequest(form)
      const saved = await (id === null ? createEnemyType({ projectId, body }) : updateEnemyType({ id, projectId, body })).unwrap()
      // Changes that were made while it was saved stay unsaved.
      setEdited((current) => (current?.key === key ? { ...current, id: saved.id, stored: form } : current))
    })
    setIsBusy(false)
  }

  const remove = async () => {
    if (!draft || isBusy) return
    const { key, id } = draft
    setIsBusy(true)
    setAttempt(attempt + 1)
    await deleteAction.run(async () => {
      if (id !== null) {
        await deleteEnemyType({ id, projectId }).unwrap()
        setDeletedId(id)
      }
      setEdited((current) => (current?.key === key ? null : current))
    })
    setIsBusy(false)
  }

  return (
    <>
      <AppDialog
        open={open}
        onClose={() => leaveDraft(onClose)}
        error={saveAction.error ?? deleteAction.error}
        title="Configure Enemies"
        maxWidth={false}
        paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', height: hasNoSprites ? undefined : 'min(720px, 90vh)', maxHeight: '90vh' }}
        contentSx={{ p: '0 !important', overflow: 'hidden' }}
        actionsJustify="flex-end"
        actions={
          <>
            <Button onClick={() => leaveDraft(onClose)} sx={dialogCancelButtonSx}>{isUnsaved || hasNoSprites ? 'Cancel' : 'Close'}</Button>
            {!hasNoSprites && (
              <Button
                variant="contained" startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />} disabled={!isUnsaved || isBusy}
                onClick={() => void save()} sx={dialogPrimaryButtonSx}
              >
                Save Changes
              </Button>
            )}
          </>
        }
      >
        {hasNoSprites ? <MissingSprite title="An enemy needs a sprite" hasLostSprite={false} onImport={onImportSprite} /> : !isReady ? (
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Typography role="status" sx={hintSx}>{query.isError ? 'Could not load the enemies.' : 'Loading enemies…'}</Typography>
            {query.isError && <Button onClick={() => void query.refetch()} sx={dialogSecondaryButtonSx}>Try again</Button>}
          </Box>
        ) : (
          <>
            {draft && <SectionTabs idPrefix="enemy" sections={SECTIONS} selected={section} markOf={markOf} onSelect={setSection} />}
            {/* Each panel scrolls on its own if they are side by side. Otherwise they scroll together. */}
            <Box
              sx={{
                display: 'grid', gap: 2, flex: 1, minHeight: 0, px: { xs: 2, sm: 3 }, pt: 1.5, pb: 1, overflowY: { xs: 'auto', md: 'hidden' },
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'clamp(176px, 18vw, 232px) minmax(0, 1fr) clamp(288px, 28vw, 340px)' },
                gridAutoRows: { xs: 'max-content', md: 'minmax(0, 1fr)' },
              }}
            >
              <EnemyList rows={rows} selectedKey={draft?.key ?? null} onSelect={select} onCreate={create} />
              {draft ? (
                <Box role="tabpanel" id="enemy-section" aria-labelledby={`enemy-tab-${section}`} sx={{ display: 'contents' }}>
                  {section === 'character' ? (
                    <>
                      <EnemyPreviewPanel
                        key={`preview-${draft.key}`}
                        sprite={selectedSprite}
                        sprites={spriteOptions}
                        collisionBox={formToCollisionBox(draft.form)}
                        onResizeBox={(box) => change(collisionBoxToForm(box))}
                        onEditSprite={editSprite}
                      />
                      <EnemyInspectorPanel
                        key={`inspector-${draft.key}`}
                        sprites={selectableSprites(spriteOptions, 'character', draft.stored?.spriteId)}
                        project={project}
                        contactTags={contactTags}
                        form={draft.form}
                        groups={groups}
                        onChange={change}
                        onDuplicate={() => leaveDraft(() => setEdited(duplicateEnemy(draft, rows)))}
                        onDelete={() => void remove()}
                      />
                    </>
                  ) : selectedSprite ? (
                    <AttacksPanel
                      key={draft.key}
                      attacks={draft.form.attacks}
                      selection={attackSelection}
                      sprite={selectedSprite}
                      sprites={spriteOptions}
                      collisionBox={formToCollisionBox(draft.form)}
                      noticesPlayer={draft.form.noticesPlayer}
                      brokenLink={problem?.link ?? null}
                      groups={groups}
                      onSelect={setAttackSelection}
                      onChange={(attacks) => change({ attacks })}
                      onShowSenses={() => {
                        setSection('character')
                        openGroup('senses')
                      }}
                      onEditSprite={editSprite}
                    />
                  ) : (
                    <Box sx={{ ...panelSx, gridColumn: { md: '2 / -1' }, alignItems: 'center', justifyContent: 'center' }}>
                      <Button onClick={() => setSection('character')} sx={dialogPrimaryButtonSx}>Choose a sprite first</Button>
                    </Box>
                  )}
                </Box>
              ) : (
                <Box sx={{ ...panelSx, gridColumn: { md: '2 / -1' }, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <Typography sx={hintSx}>An enemy has a sprite, a speed and a collision box.</Typography>
                  <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={create} sx={dialogSecondaryButtonSx}>New enemy</Button>
                </Box>
              )}
            </Box>
          </>
        )}
      </AppDialog>
      <DiscardChangesDialog
        open={interrupted !== null}
        subject="enemy"
        onKeep={() => setInterrupted(null)}
        onDiscard={() => {
          setInterrupted(null)
          interrupted?.proceed()
        }}
      />
    </>
  )
}
