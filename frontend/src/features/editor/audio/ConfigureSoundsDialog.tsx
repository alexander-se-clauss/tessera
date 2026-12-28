import SaveRoundedIcon from '@mui/icons-material/SaveRounded'
import { Box, Button, Typography } from '@mui/material'
import { useState } from 'react'
import { SectionTabs } from '../components/actor-settings/SectionTabs'
import { AppDialog } from '../components/AppDialog'
import { dialogCancelButtonSx, dialogPrimaryButtonSx, dialogSecondaryButtonSx } from '../components/dialogButtonStyles'
import { DiscardChangesDialog } from '../components/dialogs/DiscardChangesDialog'
import { miniActionSx } from '../components/miniActionSx'
import { ProblemMark } from '../components/ProblemMark'
import { BUNDLED_CLIPS, type PlayableClip } from '../model/audioClips'
import {
  applyPreset, customCues, hasSameSounds, SOUND_CUES, SOUND_OFF, SOUND_PRESETS, type ProjectSounds, type SoundChoice, type SoundCue, type SoundPreset, type SoundSection,
  withSound,
} from '../model/soundCues'
import { useListAudioClipsQuery } from './audioApi'
import { AudioClipPicker } from './AudioClipPicker'

const SECTIONS: ReadonlyArray<{ id: SoundSection; label: string }> = [
  { id: 'music', label: 'Music' },
  { id: 'combat', label: 'Combat' },
  { id: 'items', label: 'Items' },
  { id: 'world', label: 'World' },
  { id: 'menus', label: 'Menus' },
  { id: 'outcomes', label: 'Outcomes' },
]

type ConfigureSoundsDialogProps = {
  open: boolean
  projectId: number
  /** The stored ones. */
  sounds: ProjectSounds
  error: string | null
  isSaving: boolean
  presets?: SoundPreset[]
  bundledClips?: PlayableClip[]
  onOpenLibrary: () => void
  onClose: () => void
  onSave: (sounds: ProjectSounds) => void
}

/** Chooses the sounds of the whole project. Everything is a draft until it is saved. */
export function ConfigureSoundsDialog({
  open, projectId, sounds, error, isSaving, presets = SOUND_PRESETS, bundledClips = BUNDLED_CLIPS, onOpenLibrary, onClose, onSave,
}: ConfigureSoundsDialogProps) {
  const [draft, setDraft] = useState(sounds)
  const [section, setSection] = useState<SoundSection>('music')
  /** A preset that would replace choices of the creator. */
  const [conflict, setConflict] = useState<{ preset: SoundPreset; cues: SoundCue[] } | null>(null)
  const [isLeaving, setIsLeaving] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    setConflict(null)
    setIsLeaving(false)
    if (open) {
      setDraft(sounds)
      setSection('music')
    }
  }
  const { data: clips } = useListAudioClipsQuery(projectId, { skip: !open })

  const isMissing = (cue: SoundCue) => {
    const choice = draft[cue]
    return clips !== undefined && choice !== undefined && choice !== SOUND_OFF && ![...clips, ...bundledClips].some(({ reference }) => reference === choice)
  }
  const close = () => {
    if (hasSameSounds(draft, sounds)) onClose()
    else setIsLeaving(true)
  }
  const choosePreset = (preset: SoundPreset) => {
    const cues = customCues(draft, preset, presets)
    if (cues.length > 0) setConflict({ preset, cues })
    else setDraft(applyPreset(draft, preset, []))
  }
  const resolveConflict = (kept: SoundCue[]) => {
    if (conflict) setDraft(applyPreset(draft, conflict.preset, kept))
    setConflict(null)
  }

  return (
    <AppDialog
      open={open}
      onClose={close}
      error={error}
      title="Configure Sounds"
      maxWidth="md"
      height="640px"
      actions={
        <>
          <Button onClick={onOpenLibrary} sx={dialogSecondaryButtonSx}>Music & sounds…</Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={close} sx={dialogCancelButtonSx}>Cancel</Button>
            <Button variant="contained" startIcon={<SaveRoundedIcon sx={{ fontSize: 16 }} />} disabled={isSaving} onClick={() => onSave(draft)} sx={dialogPrimaryButtonSx}>
              Save Changes
            </Button>
          </Box>
        </>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Typography sx={{ flex: 1, fontSize: 13, color: 'text.secondary' }}>
          What the game plays everywhere, unless a single place has its own sound.
        </Typography>
        {presets.map((preset) => (
          <Button key={preset.id} onClick={() => choosePreset(preset)} sx={{ ...miniActionSx, flexShrink: 0 }}>{`Use “${preset.name}”`}</Button>
        ))}
      </Box>
      {/* The tabs have their own padding for dialogs without one. */}
      <Box sx={{ mx: { xs: -1, sm: -3 }, flexShrink: 0 }}>
        <SectionTabs
          idPrefix="sounds" sections={SECTIONS} selected={section} onSelect={setSection}
          markOf={(id) => (SOUND_CUES.some((cue) => cue.section === id && isMissing(cue.id)) ? <ProblemMark problem="repair" /> : undefined)}
        />
      </Box>
      <Box
        id="sounds-section" role="tabpanel" aria-labelledby={`sounds-tab-${section}`}
        sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pt: 2.5, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: 3, rowGap: 2, alignContent: 'start' }}
      >
        {SOUND_CUES.filter((cue) => cue.section === section).map(({ id, kind, label }) => (
          <AudioClipPicker<SoundChoice>
            key={id} projectId={projectId} kind={kind} label={label} value={draft[id] ?? null} emptyLabel="Not set" hasOff bundledClips={bundledClips}
            onChange={(choice) => setDraft((current) => withSound(current, id, choice))}
          />
        ))}
      </Box>

      <AppDialog
        open={conflict !== null}
        onClose={() => setConflict(null)}
        title="Replace your own choices?"
        maxWidth="xs"
        actions={
          <>
            <Button onClick={() => resolveConflict([])} sx={dialogSecondaryButtonSx}>Replace all</Button>
            <Button variant="contained" onClick={() => resolveConflict(conflict?.cues ?? [])} sx={dialogPrimaryButtonSx}>Keep mine</Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          {`You have chosen these yourself: ${conflict?.cues.map((cue) => SOUND_CUES.find(({ id }) => id === cue)!.label).join(', ')}. `}
          {`“${conflict?.preset.name}” has other sounds for them.`}
        </Typography>
      </AppDialog>
      <DiscardChangesDialog open={isLeaving} subject="sound setup" onKeep={() => setIsLeaving(false)} onDiscard={onClose} />
    </AppDialog>
  )
}
