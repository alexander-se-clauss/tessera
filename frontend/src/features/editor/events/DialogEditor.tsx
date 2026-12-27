import AddIcon from '@mui/icons-material/Add'
import DownIcon from '@mui/icons-material/ArrowDownward'
import UpIcon from '@mui/icons-material/ArrowUpward'
import DeleteIcon from '@mui/icons-material/DeleteOutlined'
import { Box, Button, ButtonBase, TextField, Typography } from '@mui/material'
import { type ReactNode, useState } from 'react'
import { hintSx, panelSx } from '../components/actor-settings/panelStyles'
import { rowSx } from '../components/actor-settings/rowStyles'
import { useGroups } from '../components/actor-settings/useGroups'
import { AppDialog } from '../components/AppDialog'
import { sectionLabelSx } from '../components/assetDialogStyles'
import { HeaderButton } from '../components/configure-enemies/HeaderButton'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../components/dialogButtonStyles'
import { DiscardChangesDialog } from '../components/dialogs/DiscardChangesDialog'
import type { ProjectItems } from '../components/ItemIdField'
import { OptionsMenu } from '../components/OptionsMenu'
import { ProblemMark } from '../components/ProblemMark'
import { type Dialog, type DialogChoice, type DialogNode, dialogProblems, MAX_DIALOG_CHOICES, MAX_DIALOG_NODES, MAX_DIALOG_TEXT } from '../model/dialog'
import type { GameMap, MapEvent } from '../model/types'
import { type ChoiceGroupId, ChoiceSettings } from './ChoiceSettings'
import { addChoice, addNode, changeChoice, changeNode, deleteChoice, deleteNode, moveChoice, setChoiceTarget, setNodeTarget } from './dialogDraft'
import { StepTargetField } from './StepTargetField'
import { stepTitle } from './stepTitle'
import { useCheckpoints } from './useCheckpoints'

type DialogEditorProps = {
  dialog: Dialog
  /** The map of the message, and all of its events. */
  mapId: number
  mapEvents: MapEvent[]
  maps: GameMap[]
  projectItems: ProjectItems
  onSave: (dialog: Dialog) => void
  onClose: () => void
}

const listSx = { display: 'flex', flexDirection: 'column', gap: 0.5 }
const ellipsisSx = { flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

/** Edits the steps and answers of a message. Nothing is stored before "Save dialog". */
export function DialogEditor({ dialog: stored, mapId, mapEvents, maps, projectItems, onSave, onClose }: DialogEditorProps) {
  const [dialog, setDialog] = useState(stored)
  const [selectedId, setSelectedId] = useState(stored.entryId)
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null)
  const [isDiscarding, setIsDiscarding] = useState(false)
  const { groups } = useGroups<ChoiceGroupId>()
  const checkpoints = useCheckpoints(maps, mapId, mapEvents)

  const { nodes } = dialog
  const node = nodes.find(({ id }) => id === selectedId) ?? nodes[0]
  const choices = node.choices ?? []
  const choice = choices.find(({ id }) => id === selectedChoiceId) ?? choices[0] ?? null
  const choiceIndex = choices.findIndex(({ id }) => id === choice?.id)
  const problems = dialogProblems(dialog)
  const nodeProblems = problems.filter(({ nodeId }) => nodeId === node.id)
  const ownProblems = nodeProblems.filter(({ choiceId }) => choiceId === undefined)
  const textProblem = ownProblems.find(({ field }) => field === 'text')?.message
  const generalProblems = [...problems.filter(({ nodeId }) => nodeId === undefined), ...nodeProblems.filter(({ field }) => field === undefined)]

  const changeSelected = (change: (node: DialogNode) => DialogNode) => setDialog((current) => changeNode(current, node.id, change))
  const changeSelectedChoice = (next: DialogChoice) => changeSelected((current) => changeChoice(current, next.id, () => next))
  const selectNode = (id: string) => {
    setSelectedId(id)
    setSelectedChoiceId(null)
  }
  const createNode = () => {
    const added = addNode(dialog)
    setDialog(added.dialog)
    selectNode(added.nodeId)
  }
  /** The selection stays, so that the other targets can be set, too. */
  const createTarget = (link: (node: DialogNode, target: string) => DialogNode) => {
    const added = addNode(dialog)
    setDialog(changeNode(added.dialog, node.id, (current) => link(current, added.nodeId)))
  }
  const createChoice = () => {
    const added = addChoice(node)
    changeSelected(() => added.node)
    setSelectedChoiceId(added.choiceId)
  }
  const close = () => {
    if (JSON.stringify(dialog) === JSON.stringify(stored)) onClose()
    else setIsDiscarding(true)
  }
  const save = () => {
    onSave(dialog)
    onClose()
  }

  return (
    <AppDialog
      open
      onClose={close}
      title="Edit dialog"
      maxWidth={false}
      paperSx={{ width: 'min(1200px, calc(100vw - 48px))', maxWidth: 'none', height: 'min(720px, 90vh)', maxHeight: '90vh' }}
      contentSx={{ p: '0 !important', overflow: 'hidden' }}
      actions={
        <>
          <Typography role="status" sx={{ ...hintSx, color: 'error.main' }}>{problems.length > 0 && 'Correct the marked steps before saving.'}</Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={close} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button variant="contained" disabled={problems.length > 0} onClick={save} sx={dialogPrimaryButtonSx}>Save dialog</Button>
          </Box>
        </>
      }
    >
      <Box
        sx={{
          display: 'grid', gap: 2, flex: 1, minHeight: 0, px: { xs: 2, sm: 3 }, pt: 1.5, pb: 1, overflowY: { xs: 'auto', md: 'hidden' },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '260px minmax(0, 1fr) 340px' }, gridTemplateRows: { md: 'minmax(0, 1fr)' },
        }}
      >
        <Box sx={panelSx}>
          <PanelHeader title="Steps">
            <HeaderButton label="New step" disabled={nodes.length >= MAX_DIALOG_NODES} onClick={createNode}><AddIcon sx={{ fontSize: 18 }} /></HeaderButton>
          </PanelHeader>
          <Box role="group" aria-label="Steps" sx={listSx}>
            {nodes.map((item, index) => (
              <ButtonBase key={item.id} aria-pressed={item === node} onClick={() => selectNode(item.id)} sx={rowSx(item === node)}>
                <Box component="span" sx={ellipsisSx}>{stepTitle(item, index)}</Box>
                {item.id === dialog.entryId && <Box component="span" sx={{ fontSize: 11, color: 'text.secondary' }}>Start</Box>}
                {problems.some(({ nodeId }) => nodeId === item.id) && <ProblemMark problem="correction" />}
              </ButtonBase>
            ))}
          </Box>
        </Box>

        <Box sx={panelSx}>
          <PanelHeader title={`Step ${nodes.indexOf(node) + 1}`}>
            <OptionsMenu
              label="Step options"
              options={[
                ...(node.id !== dialog.entryId ? [{ label: 'Start with this step', onChoose: () => setDialog({ ...dialog, entryId: node.id }) }] : []),
                {
                  label: 'Delete step', isDestructive: true, confirmation: 'Click again to delete it', hint: nodes.length === 1 ? 'A dialog needs at least one step.' : 'Links to it have to be changed.',
                  onChoose: () => { setDialog(deleteNode(dialog, node.id)); if (nodes.length > 1) setSelectedChoiceId(null) },
                },
              ]}
            />
          </PanelHeader>
          {generalProblems.map(({ message }) => <Typography key={message} role="alert" sx={{ ...hintSx, color: 'error.main' }}>{message}</Typography>)}
          <TextField
            label="Text" multiline minRows={4} maxRows={10} value={node.text} error={!!textProblem} helperText={textProblem}
            onChange={({ target }) => changeSelected((current) => ({ ...current, text: target.value }))}
            slotProps={{ htmlInput: { maxLength: MAX_DIALOG_TEXT } }}
          />
          {choices.length === 0 && (
            <StepTargetField
              shortLabel="Then" label="Step leads to" nodes={nodes} value={node.nextId}
              onChange={(target) => changeSelected((current) => setNodeTarget(current, target))} onCreate={() => createTarget(setNodeTarget)}
            />
          )}
          <Box sx={{ ...listSx, gap: 1 }}>
            <PanelHeader title="Answers">
              {choice && (
                <>
                  <HeaderButton label="Move answer up" disabled={choiceIndex <= 0} onClick={() => changeSelected((current) => moveChoice(current, choice.id, -1))}><UpIcon sx={{ fontSize: 16 }} /></HeaderButton>
                  <HeaderButton label="Move answer down" disabled={choiceIndex >= choices.length - 1} onClick={() => changeSelected((current) => moveChoice(current, choice.id, 1))}><DownIcon sx={{ fontSize: 16 }} /></HeaderButton>
                  <HeaderButton
                    label="Delete answer"
                    onClick={() => {
                      changeSelected((current) => deleteChoice(current, choice.id))
                      setSelectedChoiceId((choices[choiceIndex + 1] ?? choices[choiceIndex - 1])?.id ?? null)
                    }}
                  >
                    <DeleteIcon sx={{ fontSize: 16 }} />
                  </HeaderButton>
                </>
              )}
              <HeaderButton label="New answer" disabled={choices.length >= MAX_DIALOG_CHOICES} onClick={createChoice}><AddIcon sx={{ fontSize: 18 }} /></HeaderButton>
            </PanelHeader>
            {choices.length === 0
              ? <Typography sx={hintSx}>Without answers, the player goes on with K.</Typography>
              : (
                <Box role="group" aria-label="Answers" sx={listSx}>
                  {choices.map((item) => (
                    <ButtonBase key={item.id} aria-pressed={item === choice} onClick={() => setSelectedChoiceId(item.id)} sx={rowSx(item === choice)}>
                      <Box component="span" sx={ellipsisSx}>{item.label.trim() || 'Empty answer'}</Box>
                      {!!item.cost && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>{item.cost} rupees</Box>}
                      {nodeProblems.some(({ choiceId }) => choiceId === item.id) && <ProblemMark problem="correction" />}
                    </ButtonBase>
                  ))}
                </Box>
              )}
          </Box>
        </Box>

        <Box sx={panelSx}>
          {choice ? (
            // The number fields keep what is typed, so each answer needs its own ones.
            <ChoiceSettings
              key={choice.id} choice={choice} nodes={nodes} problems={nodeProblems.filter(({ choiceId }) => choiceId === choice.id)}
              projectItems={projectItems} checkpoints={checkpoints} groups={groups} onChange={changeSelectedChoice}
              onCreateTarget={(field) => createTarget((current, target) => changeChoice(current, choice.id, (item) => setChoiceTarget(item, field, target)))}
            />
          ) : <Typography sx={hintSx}>Add an answer to let the player choose. It can need an item, a checkpoint or rupees.</Typography>}
        </Box>
      </Box>
      <DiscardChangesDialog open={isDiscarding} subject="dialog" onKeep={() => setIsDiscarding(false)} onDiscard={onClose} />
    </AppDialog>
  )
}

function PanelHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', height: 28, gap: 0.5, flexShrink: 0 }}>
      <Typography sx={{ ...sectionLabelSx, mr: 'auto' }}>{title}</Typography>
      {children}
    </Box>
  )
}
