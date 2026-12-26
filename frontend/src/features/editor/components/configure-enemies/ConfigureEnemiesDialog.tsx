import AddIcon from '@mui/icons-material/Add'
import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Typography } from '@mui/material'
import { useEffect, useMemo, useState } from 'react'
import { useCreateEnemyTypeMutation, useDeleteEnemyTypeMutation, useListEnemyTypesQuery, useUpdateEnemyTypeMutation } from '../../api/editorApi'
import { useDialogAction } from '../../hooks/useDialogAction'
import type { Tileset } from '../../model/types'
import { collisionBoxToForm, formToCollisionBox } from '../actor-settings/actorForm'
import { MissingSprite } from '../actor-settings/MissingSprite'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import { toSpriteOption } from '../actor-settings/spriteOptions'
import { useGroups } from '../actor-settings/useGroups'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { DiscardChangesDialog } from '../dialogs/DiscardChangesDialog'
import { duplicateEnemy, type EnemyDraft, type EnemyForm, type EnemyGroupId, enemyToDraft, firstProblem, formToRequest, hasUnsavedChanges, newEnemy } from './enemyDraft'
import { EnemyInspectorPanel } from './EnemyInspectorPanel'
import { EnemyList } from './EnemyList'
import { EnemyPreviewPanel } from './EnemyPreviewPanel'

type ConfigureEnemiesDialogProps = {
  open: boolean
  projectId: number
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

const NO_TAGS: string[] = []

/** Creates and changes the enemy types of the project. One of them is edited at a time, until it is saved. */
export function ConfigureEnemiesDialog({ open, projectId, sprites, areSpritesLoaded, enemyTypeId, importedSpriteId, contactTags = NO_TAGS, onImportSprite, onEditSprite, onClose }: ConfigureEnemiesDialogProps) {
  const query = useListEnemyTypesQuery(projectId, { skip: !open })
  const [createEnemyType] = useCreateEnemyTypeMutation()
  const [updateEnemyType] = useUpdateEnemyTypeMutation()
  const [deleteEnemyType] = useDeleteEnemyTypeMutation()
  const spriteOptions = useMemo(() => sprites.map(toSpriteOption), [sprites])

  /** Null until the user selects or changes something. */
  const [edited, setEdited] = useState<EnemyDraft | null>(null)
  /** The list still has it until it is loaded again. */
  const [deletedId, setDeletedId] = useState<string | null>(null)
  /** What the user wanted to do while there were unsaved changes. */
  const [interrupted, setInterrupted] = useState<{ proceed: () => void } | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { groups, openGroup, openAll } = useGroups<EnemyGroupId>()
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
      openAll()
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
  const hasNoSprites = areSpritesLoaded && sprites.length === 0
  const isReady = areSpritesLoaded && query.data !== undefined

  // An error is shown until the next attempt of either action, or until another enemy is selected.
  const errorScope = `${open} ${draft?.key} ${attempt}`
  const saveAction = useDialogAction(errorScope, 'Could not save the enemy.')
  const deleteAction = useDialogAction(errorScope, 'Could not delete the enemy.')

  const frameOf = (spriteId: number | '') => spriteOptions.find(({ id }) => id === spriteId)?.previewFrame ?? null
  const rowOfDraft = (shown: EnemyDraft) => ({ key: shown.key, name: shown.form.name, frame: frameOf(shown.form.spriteId), isUnsaved })
  const rows = enemyTypes.map(({ id, name, spriteId }) => (
    draft?.id === id ? rowOfDraft(draft) : { key: id, name, frame: frameOf(spriteId), isUnsaved: false }
  ))
  // A new one is not in the list until it is loaded again.
  if (draft && !enemyTypes.some(({ id }) => id === draft.id)) rows.push(rowOfDraft(draft))

  /** Asks first if the changes would be lost. */
  const leaveDraft = (proceed: () => void) => {
    if (isUnsaved) setInterrupted({ proceed })
    else proceed()
  }
  const change = (changes: Partial<EnemyForm>) => {
    if (draft) setEdited({ ...draft, form: { ...draft.form, ...changes } })
  }
  const create = () => leaveDraft(() => {
    const sprite = spriteOptions.find(({ id }) => id === importedSpriteId) ?? spriteOptions[0]
    setEdited(newEnemy(enemyTypes, sprite?.id ?? ''))
  })
  const select = (key: string) => {
    const enemyType = enemyTypes.find(({ id }) => id === key)
    if (enemyType && draft?.id !== key) leaveDraft(() => setEdited(enemyToDraft(enemyType)))
  }

  const save = async () => {
    if (!draft || isBusy) return
    const problem = firstProblem(draft.form, new Set(spriteOptions.map(({ id }) => id)))
    if (problem) {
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
          // Each panel scrolls on its own if they are side by side. Otherwise they scroll together.
          <Box
            sx={{
              display: 'grid', gap: 2, flex: 1, minHeight: 0, px: { xs: 2, sm: 3 }, pt: 1.5, pb: 1, overflowY: { xs: 'auto', md: 'hidden' },
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'clamp(176px, 18vw, 232px) minmax(0, 1fr) clamp(288px, 28vw, 340px)' },
              gridAutoRows: { xs: 'max-content', md: 'minmax(0, 1fr)' },
            }}
          >
            <EnemyList rows={rows} selectedKey={draft?.key ?? null} onSelect={select} onCreate={create} />
            {draft ? (
              <>
                <EnemyPreviewPanel
                  key={`preview-${draft.key}`}
                  sprite={selectedSprite}
                  collisionBox={formToCollisionBox(draft.form)}
                  onResizeBox={(box) => change(collisionBoxToForm(box))}
                  onEditSprite={() => { if (selectedSprite) onEditSprite(selectedSprite.tileset) }}
                />
                <EnemyInspectorPanel
                  key={`inspector-${draft.key}`}
                  sprites={spriteOptions}
                  contactTags={contactTags}
                  form={draft.form}
                  groups={groups}
                  onChange={change}
                  onDuplicate={() => leaveDraft(() => setEdited(duplicateEnemy(draft, rows)))}
                  onDelete={() => void remove()}
                />
              </>
            ) : (
              <Box sx={{ ...panelSx, gridColumn: { md: '2 / -1' }, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                <Typography sx={hintSx}>An enemy has a sprite, a speed and a collision box.</Typography>
                <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={create} sx={dialogSecondaryButtonSx}>New enemy</Button>
              </Box>
            )}
          </Box>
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
