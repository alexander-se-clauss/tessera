import AddRoundedIcon from '@mui/icons-material/AddRounded'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import { Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { newPhaseName, phaseNameProblem, STANDARD_PHASE_NAME, STORY_LIMITS, type Story, type StoryPhase } from '../../model/story'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx } from '../dialogButtonStyles'
import { miniActionSx } from '../miniActionSx'
import { DiscardChangesDialog } from './DiscardChangesDialog'

type StoryDialogProps = {
  open: boolean
  /** The stored one. */
  story: Story
  error: string | null
  isSaving: boolean
  onClose: () => void
  onSave: (story: Story) => void
}

const rowSx = { display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) 32px', columnGap: 1.25, alignItems: 'start' }
const numberSx = { fontSize: 12, lineHeight: '36px', textAlign: 'right', color: 'text.secondary' }
const orderSx = { mt: 0.5, fontSize: 12, color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }

/** Names the phases of the story. Everything is a draft until it is saved. The order is fixed, because each phase builds on the one before. */
export function StoryDialog({ open, story, error, isSaving, onClose, onSave }: StoryDialogProps) {
  /** Keeps the revision that the changes are based on, also when the project is loaded again. */
  const [base, setBase] = useState(story)
  const [phases, setPhases] = useState<StoryPhase[]>(story.phases)
  const [isLeaving, setIsLeaving] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setIsLeaving(false)
    if (open) {
      setBase(story)
      setPhases(story.phases)
    }
  }

  const addedId = useRef<string | null>(null)
  const addedField = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!addedId.current) return
    addedId.current = null
    addedField.current?.select()
  }, [phases])

  const isChanged = JSON.stringify(phases) !== JSON.stringify(base.phases)
  const isValid = phases.every(({ id }) => phaseNameProblem(phases, id) === null)
  const close = () => {
    if (isChanged) setIsLeaving(true)
    else onClose()
  }
  const add = () => {
    const id = crypto.randomUUID()
    addedId.current = id
    setPhases([...phases, { id, name: newPhaseName(phases) }])
  }
  const save = () => onSave({ revision: base.revision, phases: phases.map(({ id, name }) => ({ id, name: name.trim() })) })

  return (
    <AppDialog
      open={open}
      onClose={close}
      error={error}
      title="Story"
      maxWidth="sm"
      actions={
        <>
          <Button onClick={close} sx={dialogCancelButtonSx}>Cancel</Button>
          <Button variant="contained" disabled={isSaving || !isChanged || !isValid} onClick={save} sx={dialogPrimaryButtonSx}>Save Changes</Button>
        </>
      }
    >
      <Typography sx={{ mb: 2, fontSize: 13, color: 'text.secondary' }}>
        The game starts in {STANDARD_PHASE_NAME} and goes through the phases in this order. Each phase builds on the one before.
      </Typography>
      <Box component="ol" aria-label="Story phases" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box component="li" sx={rowSx}>
          <Typography aria-hidden sx={numberSx}>1</Typography>
          <Box>
            <Typography sx={{ fontSize: 14, lineHeight: '36px' }}>{STANDARD_PHASE_NAME}</Typography>
            <Typography sx={{ ...orderSx, mt: 0 }}>Built in. Every game starts here.</Typography>
          </Box>
        </Box>
        {phases.map((phase, index) => {
          const problem = phaseNameProblem(phases, phase.id)
          const previous = index === 0 ? STANDARD_PHASE_NAME : phases[index - 1].name.trim() || `phase ${index + 1}`
          return (
            <Box key={phase.id} component="li" sx={rowSx}>
              <Typography aria-hidden sx={numberSx}>{index + 2}</Typography>
              <Box sx={{ minWidth: 0 }}>
                <TextField
                  inputRef={index === phases.length - 1 ? addedField : undefined}
                  fullWidth
                  value={phase.name}
                  error={problem !== null}
                  helperText={problem}
                  slotProps={{ htmlInput: { 'aria-label': `Name of phase ${index + 2}`, maxLength: STORY_LIMITS.name } }}
                  onChange={(event) => setPhases(phases.map((other) => (other.id === phase.id ? { ...other, name: event.target.value } : other)))}
                />
                <Typography sx={orderSx}>{`After ${previous}`}</Typography>
              </Box>
              <Tooltip title="Delete phase">
                <IconButton aria-label={`Delete phase ${phase.name.trim() || index + 2}`} onClick={() => setPhases(phases.filter(({ id }) => id !== phase.id))} sx={{ width: 32, height: 32, mt: '2px', color: 'text.secondary' }}>
                  <DeleteOutlineIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            </Box>
          )
        })}
      </Box>
      <Button onClick={add} disabled={phases.length >= STORY_LIMITS.phases} startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />} sx={{ ...miniActionSx, mt: 2, ml: '30px', alignSelf: 'flex-start', flexShrink: 0 }}>
        Add phase
      </Button>
      <DiscardChangesDialog open={isLeaving} subject="story" onKeep={() => setIsLeaving(false)} onDiscard={onClose} />
    </AppDialog>
  )
}
