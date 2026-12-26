import LinkIcon from '@mui/icons-material/Link'
import { Box, Button, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { dialogSecondaryButtonSx } from '../../../components/dialogButtonStyles'

type MirroredSideProps = {
  /** The shown side, such as "Right". */
  side: string
  /** The side that it mirrors. Null if that was deleted. */
  source: string | null
  onEditSource: () => void
  onUnlink: () => void
}

/** Replaces the sheet while a side has no frames of its own. */
export function MirroredSide({ side, source, onEditSource, onUnlink }: MirroredSideProps) {
  return (
    <Box sx={{ m: 'auto', px: 4, maxWidth: 420, textAlign: 'center' }}>
      <LinkIcon sx={{ fontSize: 28, color: '#5d9eff', mb: 1 }} />
      <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>{`${side} mirrors ${source ?? 'a deleted direction'}`}</Typography>
      <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
        {source === null
          ? 'Unlink to choose own frames for this side.'
          : `Every change of ${source} also appears here. Unlink to edit the frames of this side on their own.`}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
        {source !== null && <Button onClick={onEditSource} sx={dialogSecondaryButtonSx}>{`Edit ${source}`}</Button>}
        <Button onClick={onUnlink} sx={dialogSecondaryButtonSx}>Unlink</Button>
      </Box>
    </Box>
  )
}

type MirrorButtonProps = {
  /** The side to mirror, such as "left". */
  source: string
  /** Own frames or steps that the link replaces. The user confirms this. */
  ownCount: number
  itemName: string
  onLink: () => void
}

export function MirrorButton({ source, ownCount, itemName, onLink }: MirrorButtonProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  return (
    <Tooltip describeChild title={ownCount > 0 ? `Replaces the ${itemName}s of this direction by a live mirror of ${source}` : `Shows ${source} mirrored, also after later changes`}>
      <Button
        startIcon={<LinkIcon />} color={isConfirming ? 'error' : 'primary'}
        onClick={() => { if (ownCount > 0 && !isConfirming) setIsConfirming(true); else onLink() }}
        sx={{ alignSelf: 'flex-start', textTransform: 'none', flexShrink: 0 }}
      >
        {isConfirming ? `Replace ${ownCount} ${itemName}${ownCount === 1 ? '' : 's'}?` : `Mirror ${source}`}
      </Button>
    </Tooltip>
  )
}

export function LinkedHint({ source }: { source: string }) {
  return <Typography sx={{ fontSize: 12, color: 'rgba(220,230,245,0.52)' }}>{`Linked to ${source}`}</Typography>
}
