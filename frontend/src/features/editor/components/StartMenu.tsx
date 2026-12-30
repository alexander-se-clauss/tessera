import ArrowUpIcon from '@mui/icons-material/KeyboardArrowUpRounded'
import { Box, Button, ButtonBase, Popover, Tooltip, Typography } from '@mui/material'
import { type ReactNode, useId, useState } from 'react'
import { editorTokens as tok } from '../../../app/theme'
import { mapName, tileText } from '../events/warpTexts'
import type { EntryPoint, GameMap } from '../model/types'
import { dialogSecondaryButtonSx } from './dialogButtonStyles'

export type StartPositions = {
  maps: GameMap[]
  gameStart: EntryPoint | null
  /** "Test from here" of the open map. Play prefers it to Game Start. */
  testPosition: EntryPoint | null
  onClearTestPosition: () => void
  /** Shows Game Start in the inspector, or how to place it. */
  onEditGameStart: () => void
}

type StartMenuProps = StartPositions & {
  /** Why the preview cannot start, or null. */
  blockedReason: string | null
  /** The preview covers the editor. */
  isPlaying: boolean
}

/** Tells where Play starts, behind a small button beside it. */
export function StartMenu({ maps, gameStart, testPosition, onClearTestPosition, onEditGameStart, blockedReason, isPlaying }: StartMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const id = useId()
  const isOpen = anchor !== null && !isPlaying
  const close = () => setAnchor(null)
  const placeText = (place: EntryPoint) => `${mapName(maps, place.mapId)} · ${tileText(place)}`

  return (
    <>
      <Tooltip title={isOpen ? '' : 'Where Play starts'} placement="top" describeChild>
        <ButtonBase
          aria-label="Start position" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined}
          onClick={({ currentTarget }) => setAnchor(currentTarget)}
          sx={{
            width: 20, height: 34, ml: 0.25, borderRadius: '8px', color: tok.text.muted,
            '&:hover': { background: tok.border.colorDefault, color: tok.text.primary },
            '&.Mui-focusVisible': { outline: `2px solid ${tok.accent.main}`, outlineOffset: '2px' },
          }}
        >
          <ArrowUpIcon sx={{ fontSize: 16 }} />
        </ButtonBase>
      </Tooltip>
      <Popover
        open={isOpen} anchorEl={anchor} onClose={close}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        slotProps={{ paper: { id, role: 'group', 'aria-label': 'Start position', tabIndex: -1, sx: { mt: -2, p: 2, width: 280, borderRadius: `${tok.radius.row}px`, background: tok.background.menu, border: tok.border.strong, boxShadow: tok.shadow.menu } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {testPosition && (
            <Place title="Play starts at the test position" text={placeText(testPosition)}>
              <Button onClick={() => { close(); onClearTestPosition() }} sx={dialogSecondaryButtonSx}>Clear test position</Button>
            </Place>
          )}
          <Place
            title={testPosition ? 'Restart begins at Game Start' : 'Play starts at Game Start'}
            text={gameStart ? `${placeText(gameStart)}, looks ${gameStart.facing ?? 'down'}` : 'There is no Game Start.'}
          >
            <Button onClick={() => { close(); onEditGameStart() }} sx={dialogSecondaryButtonSx}>{gameStart ? 'Edit Game Start' : 'Place Game Start'}</Button>
          </Place>
          {blockedReason && <Typography sx={{ fontSize: 12, color: 'error.main' }}>{blockedReason}</Typography>}
        </Box>
      </Popover>
    </>
  )
}

function Place({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5 }}>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{title}</Typography>
      <Typography sx={{ fontSize: 13, overflowWrap: 'anywhere', mb: 0.5 }}>{text}</Typography>
      {children}
    </Box>
  )
}
