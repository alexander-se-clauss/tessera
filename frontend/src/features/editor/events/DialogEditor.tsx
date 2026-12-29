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
import { HudIcon } from '../components/HudIcon'
import { InlineIcon } from '../components/IconLabel'
import type { ProjectItems } from '../components/ItemIdField'
import { OptionsMenu } from '../components/OptionsMenu'
import { ProblemMark } from '../components/ProblemMark'
import { allRequests, type Dialog, type DialogChoice, type DialogNode, draftProblems, hasConditions, MAX_DIALOG_CHOICES, MAX_DIALOG_NODES, MAX_DIALOG_TEXT } from '../model/dialog'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapEvent } from '../model/types'
import { ChoiceSettings } from './ChoiceSettings'
import { addChoice, addNode, changeChoice, changeNode, deleteChoice, deleteNode, moveChoice, setTarget } from './dialogDraft'
import { type DialogGroupId, ExchangeSettings } from './ExchangeSettings'
import { StepTargetField } from './StepTargetField'
import { DialogPaths } from './DialogPathList'
import { useCheckpoints } from './useCheckpoints'

type DialogEditorProps = {
  dialog: Dialog
  /** The map of the message, and all of its events. */
  mapId: number
  mapEvents: MapEvent[]
  maps: GameMap[]
  projectItems: ProjectItems
  storyPhases: StoryPhase[]
  /** Whether the message runs only once. */
  isOneTime: boolean
  onSave: (dialog: Dialog) => void
  onClose: () => void
}

const listSx = { display: 'flex', flexDirection: 'column', gap: 0.5 }
const ellipsisSx = { flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

/** Edits the steps and answers of a message. Nothing is stored before "Save dialog". */
export function DialogEditor({ dialog: stored, mapId, mapEvents, maps, projectItems, storyPhases, isOneTime, onSave, onClose }: DialogEditorProps) {
  const [dialog, setDialog] = useState(stored)
  const [selectedId, setSelectedId] = useState(stored.entryId)
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null)
  const [isDiscarding, setIsDiscarding] = useState(false)
  const { groups } = useGroups<DialogGroupId>()
  const checkpoints = useCheckpoints(maps, mapId, mapEvents)

  const { nodes } = dialog
  const node = nodes.find(({ id }) => id === selectedId) ?? nodes[0]
  const choices = node.choices ?? []
  const choice = choices.find(({ id }) => id === selectedChoiceId) ?? choices[0] ?? null
  const choiceIndex = choices.findIndex(({ id }) => id === choice?.id)
  const problems = draftProblems(dialog)
  const nodeProblems = problems.filter(({ nodeId }) => nodeId === node.id)
  const ownProblems = nodeProblems.filter(({ choiceId }) => choiceId === undefined)
  const textProblem = ownProblems.find(({ field }) => field === 'text')?.message
  const generalProblems = [...problems.filter(({ nodeId }) => nodeId === undefined), ...nodeProblems.filter(({ field }) => field === undefined)].map(({ message }) => message)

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

  const shared = { node, nodes, projectItems, checkpoints, isOneTime, groups }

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
          <DialogPaths dialog={dialog} projectItems={projectItems} selected={node.id} problems={problems} onSelect={selectNode} />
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
          {[...new Set(generalProblems)].map((message) => <Typography key={message} role="alert" sx={{ ...hintSx, color: 'error.main' }}>{message}</Typography>)}
          <TextField
            label="Text" multiline minRows={4} maxRows={10} value={node.text} error={!!textProblem} helperText={textProblem}
            onChange={({ target }) => changeSelected((current) => ({ ...current, text: target.value }))}
            slotProps={{ htmlInput: { maxLength: MAX_DIALOG_TEXT } }}
          />
          {choices.length === 0 && (
            <StepTargetField
              shortLabel="Then" label="Step leads to" nodes={nodes} value={node.nextId}
              onChange={(target) => changeSelected((current) => setTarget(current, 'nextId', target))} onCreate={() => createTarget((current, target) => setTarget(current, 'nextId', target))}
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
            {choices.length > 0 && (
                <Box role="group" aria-label="Answers" sx={listSx}>
                  {choices.map((item) => (
                    <ButtonBase key={item.id} aria-pressed={item === choice} onClick={() => setSelectedChoiceId(item.id)} sx={rowSx(item === choice)}>
                      <Box component="span" sx={ellipsisSx}>{item.label.trim() || 'Empty answer'}</Box>
                      {priceOf(item) > 0 && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}><InlineIcon><HudIcon name="rupee" size={16} /></InlineIcon>{priceOf(item)} rupees</Box>}
                      {nodeProblems.some(({ choiceId }) => choiceId === item.id) && <ProblemMark problem="correction" />}
                    </ButtonBase>
                  ))}
                </Box>
              )}
          </Box>
        </Box>

        <Box sx={panelSx}>
          {/* The number fields keep what is typed, so each answer and step needs its own ones. */}
          {choice ? (
            <ChoiceSettings
              storyPhases={storyPhases}
              key={choice.id} value={choice} problems={nodeProblems.filter(({ choiceId }) => choiceId === choice.id)} {...shared} onChange={changeSelectedChoice}
              onCreateTarget={(field) => createTarget((current, target) => changeChoice(current, choice.id, (item) => setTarget(item, field, target)))}
            />
          ) : (
            <ExchangeSettings
              key={node.id} value={node} subject="step" canFail={hasConditions(node)} problems={ownProblems} {...shared} onChange={(next) => changeSelected(() => next)}
              onCreateTarget={(field) => createTarget((current, target) => setTarget(current, field, target))}
            />
          )}
        </Box>
      </Box>
      <DiscardChangesDialog open={isDiscarding} subject="dialog" onKeep={() => setIsDiscarding(false)} onDiscard={onClose} />
    </AppDialog>
  )
}

/** The rupees that the player pays. */
function priceOf(choice: DialogChoice): number {
  return allRequests(choice).reduce((sum, { itemType, action, amount }) => (itemType === 'rupee' && action === 'handover' ? sum + amount : sum), 0)
}

function PanelHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', height: 28, gap: 0.5, flexShrink: 0 }}>
      <Typography sx={{ ...sectionLabelSx, mr: 'auto' }}>{title}</Typography>
      {children}
    </Box>
  )
}
