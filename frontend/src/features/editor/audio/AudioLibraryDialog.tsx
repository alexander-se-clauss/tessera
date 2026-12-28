import EditRoundedIcon from '@mui/icons-material/EditRounded'
import UploadIcon from '@mui/icons-material/UploadFileOutlined'
import { Box, Button, IconButton, List, ListItem, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { AppDialog } from '../components/AppDialog'
import { dialogCancelButtonSx } from '../components/dialogButtonStyles'
import { miniActionSx } from '../components/miniActionSx'
import { OptionsMenu } from '../components/OptionsMenu'
import { useDialogAction } from '../hooks/useDialogAction'
import { formatSize, MAX_MEGABYTES, type AudioClip, type AudioKind } from '../model/audioClips'
import { useDeleteAudioClipMutation, useListAudioClipsQuery, useRenameAudioClipMutation, useStoreAudioClipMutation } from './audioApi'
import { AuditionButton } from './AuditionButton'
import { type Audition, useAudition } from './useAudition'

type AudioLibraryDialogProps = {
  open: boolean
  projectId: number
  onClose: () => void
}

const NAMES: Record<AudioKind, string> = { music: 'music', effect: 'effect' }
const hintSx = { fontSize: 12, color: 'text.secondary' }

/** Uploads, plays, renames and deletes the clips of the project. */
export function AudioLibraryDialog({ open, projectId, onClose }: AudioLibraryDialogProps) {
  const [kind, setKind] = useState<AudioKind>('music')
  /** An error is shown until the next action. */
  const [attempt, setAttempt] = useState(0)
  const query = useListAudioClipsQuery(projectId, { skip: !open })
  const [storeClip, { isLoading: isUploading }] = useStoreAudioClipMutation()
  const [renameClip] = useRenameAudioClipMutation()
  const [deleteClip] = useDeleteAudioClipMutation()
  const audition = useAudition()
  const scope = `${open} ${kind} ${attempt}`
  const uploadAction = useDialogAction(scope, 'Could not upload the file.')
  const renameAction = useDialogAction(scope, 'Could not rename the sound.')
  const deleteAction = useDialogAction(scope, 'Could not delete the sound.')

  const clips = query.data?.filter((clip) => clip.kind === kind)
  const close = () => {
    audition.stop()
    onClose()
  }
  const upload = (file: File) => {
    setAttempt((current) => current + 1)
    return uploadAction.run(async () => {
      if (file.size > MAX_MEGABYTES[kind] * 1024 * 1024) {
        throw { status: 400, data: { message: `The file is larger than ${MAX_MEGABYTES[kind]} MB.` } }
      }
      await storeClip({ projectId, kind, file }).unwrap()
    })
  }
  const rename = (clip: AudioClip, name: string) => {
    setAttempt((current) => current + 1)
    return renameAction.run(async () => { await renameClip({ clipId: clip.id, projectId, name }).unwrap() })
  }
  const remove = (clip: AudioClip) => {
    setAttempt((current) => current + 1)
    if (audition.playing === clip.reference) audition.stop()
    return deleteAction.run(async () => { await deleteClip({ clipId: clip.id, projectId }).unwrap() })
  }

  return (
    <AppDialog
      open={open}
      onClose={close}
      title="Music & sounds"
      maxWidth="sm"
      error={uploadAction.error ?? renameAction.error ?? deleteAction.error}
      actions={<Button onClick={close} sx={dialogCancelButtonSx}>Close</Button>}
      contentSx={{ overflowY: 'auto' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 1 }}>
        <ToggleButtonGroup
          exclusive value={kind}
          onChange={(_event, value: AudioKind | null) => { if (value) { audition.stop(); setKind(value) } }}
        >
          <ToggleButton value="music">Music</ToggleButton>
          <ToggleButton value="effect">Effects</ToggleButton>
        </ToggleButtonGroup>
        <Button component="label" disabled={isUploading} startIcon={<UploadIcon />} sx={{ ...miniActionSx, flexShrink: 0 }}>
          {isUploading ? 'Uploading…' : `Upload ${NAMES[kind]}`}
          <input
            hidden type="file" accept=".mp3,.wav,.ogg,.oga,.opus"
            onChange={({ target }) => {
              const file = target.files?.[0]
              if (file) void upload(file)
              // Otherwise the same file could not be chosen again after an error.
              target.value = ''
            }}
          />
        </Button>
      </Box>
      <Typography sx={{ ...hintSx, mb: 2 }}>
        MP3, WAV (PCM) or Ogg, up to {MAX_MEGABYTES[kind]} MB. {kind === 'music' ? 'Music repeats without a pause, also here.' : 'Effects play once.'}
      </Typography>

      {query.isError ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Typography sx={{ fontSize: 13, color: 'error.light' }}>Could not load the sounds.</Typography>
          <Button onClick={() => void query.refetch()} sx={miniActionSx}>Try again</Button>
        </Box>
      ) : clips?.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
          {kind === 'music' ? 'No music in this project yet.' : 'No effects in this project yet.'}
        </Typography>
      ) : (
        <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {clips?.map((clip) => (
            <ClipRow key={clip.id} clip={clip} audition={audition} onRename={(name) => rename(clip, name)} onDelete={() => remove(clip)} />
          ))}
        </List>
      )}
    </AppDialog>
  )
}

type ClipRowProps = {
  clip: AudioClip
  audition: Audition
  onRename: (name: string) => Promise<void>
  onDelete: () => Promise<void>
}

function ClipRow({ clip, audition, onRename, onDelete }: ClipRowProps) {
  /** Null while the name is not edited. */
  const [name, setName] = useState<string | null>(null)

  const save = () => {
    const next = name?.trim()
    setName(null)
    if (next && next !== clip.name) void onRename(next)
  }

  return (
    <ListItem disablePadding sx={{ gap: 1, px: 1, py: 0.5, borderRadius: '12px', background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.035)' }}>
      <AuditionButton clip={clip} audition={audition} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        {name === null ? (
          <>
            <Typography noWrap title={clip.name} sx={{ fontSize: 14 }}>{clip.name}</Typography>
            <Typography sx={audition.failed === clip.reference ? { fontSize: 12, color: 'error.light' } : hintSx}>
              {audition.failed === clip.reference ? 'This browser cannot play the file.' : `${clip.format.toUpperCase()} · ${formatSize(clip.sizeBytes)}`}
            </Typography>
          </>
        ) : (
          <TextField
            autoFocus fullWidth value={name} onChange={({ target }) => setName(target.value)} onBlur={save}
            slotProps={{ htmlInput: { 'aria-label': `Name of ${clip.name}`, maxLength: 120 } }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save()
              if (event.key !== 'Escape') return
              // Only leaves the field. The dialog stays open.
              event.stopPropagation()
              setName(null)
            }}
          />
        )}
      </Box>
      {/* Not in the menu, which takes the focus back from the field when it closes. */}
      {name === null && (
        <Tooltip title="Rename" describeChild>
          <IconButton size="small" aria-label={`Rename ${clip.name}`} onClick={() => setName(clip.name)} sx={{ width: 28, height: 28, color: '#8b949e' }}>
            <EditRoundedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
      <OptionsMenu
        label={`Options of ${clip.name}`}
        options={[{ label: 'Delete', isDestructive: true, confirmation: 'Delete this sound?', onChoose: onDelete }]}
      />
    </ListItem>
  )
}
