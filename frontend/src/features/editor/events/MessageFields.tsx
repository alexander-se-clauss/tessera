import EditIcon from '@mui/icons-material/Edit'
import { Box, Button, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { hintSx } from '../components/actor-settings/panelStyles'
import { dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import type { ProjectItems } from '../components/ItemIdField'
import { OptionsMenu } from '../components/OptionsMenu'
import { type Dialog, dialogProblems, readableDialog } from '../model/dialog'
import { isOneTimeEvent } from '../model/eventActivation'
import type { StoryPhase } from '../model/story'
import type { GameMap, MapEvent } from '../model/types'
import { DialogEditor } from './DialogEditor'
import { dialogFromText, withDialog, withoutDialog } from './dialogDraft'
import { stepTitle } from './stepTitle'

type MessageFieldsProps = {
  event: MapEvent
  /** All events of the map. */
  mapEvents: MapEvent[]
  maps: GameMap[]
  projectItems: ProjectItems
  storyPhases: StoryPhase[]
  onChange: (properties: Record<string, unknown>) => void
}

/** What a message says: a plain text, or a dialog with answers. */
export function MessageFields({ event, mapEvents, maps, projectItems, storyPhases, onChange }: MessageFieldsProps) {
  const { properties } = event
  const [edited, setEdited] = useState<Dialog | null>(null)
  const text = typeof properties.text === 'string' ? properties.text : ''
  const dialog = readableDialog(properties)
  const hasDialog = properties.dialog != null
  const isBroken = hasDialog && (!dialog || dialogProblems(dialog).length > 0)
  const entry = dialog?.nodes.findIndex(({ id }) => id === dialog.entryId) ?? -1

  return (
    <>
      {hasDialog ? (
        <Box role="group" aria-label="Dialog" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontSize: 14 }}>{dialog ? `Dialog with ${dialog.nodes.length} ${dialog.nodes.length === 1 ? 'step' : 'steps'}` : 'Dialog'}</Typography>
              {dialog && entry >= 0 && <Typography noWrap sx={{ ...hintSx, fontSize: 12 }}>{stepTitle(dialog.nodes[entry], entry)}</Typography>}
            </Box>
            <OptionsMenu
              label="Dialog options"
              options={[{
                label: 'Use only a text', isDestructive: true, confirmation: 'Click again to remove the dialog',
                hint: text.trim() ? `The message says “${text.trim().slice(0, 60)}” again. All steps are removed.` : 'All steps are removed.',
                onChoose: () => onChange(withoutDialog(properties)),
              }]}
            />
          </Box>
          {isBroken && (
            <Typography role="alert" sx={{ ...hintSx, fontSize: 12, color: 'warning.main' }}>
              {dialog ? 'The dialog has problems, so the game shows only the text of the message. Edit the dialog to repair it.' : 'The saved dialog cannot be read, so the game shows only the text of the message.'}
            </Typography>
          )}
        </Box>
      ) : (
        <TextField
          label="Text"
          multiline
          minRows={3}
          maxRows={8}
          value={text}
          onChange={({ target }) => onChange({ ...properties, text: target.value })}
        />
      )}
      {(dialog || !hasDialog) && (
        <Button startIcon={<EditIcon sx={{ fontSize: 16 }} />} onClick={() => setEdited(dialog ?? dialogFromText(text))} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start' }}>
          {hasDialog ? 'Edit dialog…' : 'Add answers or gifts…'}
        </Button>
      )}
      {edited && (
        <DialogEditor
          dialog={edited} mapId={event.mapId} mapEvents={mapEvents} maps={maps} projectItems={projectItems} storyPhases={storyPhases} isOneTime={isOneTimeEvent(properties)}
          onSave={(saved) => onChange(withDialog(properties, saved))} onClose={() => setEdited(null)}
        />
      )}
    </>
  )
}
