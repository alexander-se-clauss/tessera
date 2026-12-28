import GraphicEqRoundedIcon from '@mui/icons-material/GraphicEqRounded'
import MusicNoteRoundedIcon from '@mui/icons-material/MusicNoteRounded'
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded'
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded'
import { Box, IconButton, Slider } from '@mui/material'
import type { ReactNode } from 'react'
import type { SoundSettings } from '../audio/soundSettings'

type SoundControlsProps = {
  settings: SoundSettings
  onChange: (settings: SoundSettings) => void
  /** After a use of the mouse, so that the keys belong to the game again. */
  onDone: () => void
}

/** Mute and the volumes in the bar above the game. */
export function SoundControls({ settings, onChange, onDone }: SoundControlsProps) {
  const { isMuted, musicVolume, effectVolume } = settings
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
      <VolumeSlider label="Music volume" icon={<MusicNoteRoundedIcon />} isMuted={isMuted} value={musicVolume} onDone={onDone}
        onChange={(value) => onChange({ ...settings, musicVolume: value })} />
      <VolumeSlider label="Effects volume" icon={<GraphicEqRoundedIcon />} isMuted={isMuted} value={effectVolume} onDone={onDone}
        onChange={(value) => onChange({ ...settings, effectVolume: value })} />
      <IconButton
        size="small" aria-label="Mute" aria-pressed={isMuted}
        onClick={({ detail }) => {
          onChange({ ...settings, isMuted: !isMuted })
          // With the keyboard, the button keeps the focus.
          if (detail > 0) onDone()
        }}
        sx={{ width: 24, height: 24, borderRadius: '8px', color: isMuted ? '#79b8ff' : '#8b949e', background: isMuted ? 'rgba(93,158,255,0.22)' : 'rgba(255,255,255,0.06)', '& svg': { fontSize: 16 } }}
      >
        {isMuted ? <VolumeOffRoundedIcon /> : <VolumeUpRoundedIcon />}
      </IconButton>
    </Box>
  )
}

type VolumeSliderProps = { label: string; icon: ReactNode; isMuted: boolean; value: number; onChange: (value: number) => void; onDone: () => void }

function VolumeSlider({ label, icon, isMuted, value, onChange, onDone }: VolumeSliderProps) {
  return (
    <Box title={label} sx={{ display: 'flex', alignItems: 'center', gap: 1, opacity: isMuted ? 0.45 : 1, '& > svg': { fontSize: 14, color: '#8b949e' } }}>
      {icon}
      <Slider
        aria-label={label} min={0} max={100} step={5} value={Math.round(value * 100)}
        onChange={(_event, next) => onChange((next as number) / 100)}
        onChangeCommitted={(event) => { if (event.type !== 'keyup' && event.type !== 'keydown' && event.type !== 'change') onDone() }}
        // The same keys would move the selection in the menu of the game.
        onKeyDown={(event) => { if (event.key.startsWith('Arrow')) event.nativeEvent.stopImmediatePropagation() }}
        sx={{ width: 64 }}
      />
    </Box>
  )
}
