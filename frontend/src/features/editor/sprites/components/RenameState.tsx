import EditIcon from '@mui/icons-material/Edit'
import { Button, IconButton, TextField, Tooltip } from '@mui/material'
import { useState } from 'react'
import { AppDialog } from '../../components/AppDialog'
import { stateNameError } from '../model/spriteDraft'
import type { SpriteState } from '../types/sprite'

type Props = {
  state: SpriteState
  states: SpriteState[]
  /** Whether the state has to keep its name. */
  isFixed: boolean
  onRename: (id: string, name: string) => void
}

export function RenameState({ state, states, isFixed, onRename }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  if (isFixed) return null

  const name = draft?.trim() ?? state.name
  const error = stateNameError(name, new Set(states.filter(other => other.id !== state.id).map(other => other.name)))
  const close = () => setDraft(null)
  const apply = () => {
    if (error) return
    onRename(state.id, name)
    close()
  }

  return (
    <>
      <Tooltip title="Rename state">
        <IconButton size="small" onClick={() => setDraft(state.name)}>
          <EditIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
      <AppDialog open={draft !== null} onClose={close} title="Rename state" maxWidth="xs" actions={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="contained" disabled={!!error} onClick={apply}>Rename</Button>
        </>
      }>
        <TextField autoFocus fullWidth label="State name" value={draft ?? ''} error={!!error} helperText={error}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              apply()
            }
          }}
        />
      </AppDialog>
    </>
  )
}
