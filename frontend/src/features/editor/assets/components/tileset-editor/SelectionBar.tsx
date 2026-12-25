import CloseIcon from '@mui/icons-material/Close'
import { Button, Tooltip, Typography } from '@mui/material'
import { editorTokens } from '../../../../../app/theme'
import { EditorToolbar, EditorToolbarButton } from '../../../components/EditorToolbar'

type SelectionBarProps = {
  /** Number of selected regions. */
  count: number
  /** Where the tiles go, or null if no tileset is chosen. */
  target: string | null
  onAdd: () => void
  onClear: () => void
}

/** What to do with the selected regions of the source image. Floats above it. */
export function SelectionBar({ count, target, onAdd, onClear }: SelectionBarProps) {
  return (
    <EditorToolbar sx={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', maxWidth: 'calc(100% - 32px)', width: 'max-content', boxSizing: 'border-box' }}>
      <Typography sx={{ px: 1, fontSize: 13, whiteSpace: 'nowrap', color: 'rgba(240,245,255,0.92)' }}>
        {count === 1 ? '1 tile selected' : `${count} tiles selected`}
      </Typography>
      <Button disabled={target === null} onClick={onAdd} sx={addButtonSx}>
        {target === null ? 'Select a tileset first' : `Add to ${target}`}
      </Button>
      <Tooltip title="Clear selection">
        <span>
          <EditorToolbarButton icon={<CloseIcon />} label="Clear selection" onClick={onClear} />
        </span>
      </Tooltip>
    </EditorToolbar>
  )
}

const addButtonSx = {
  display: 'block',
  minWidth: 0,
  height: 34,
  px: 1.5,
  borderRadius: '10px',
  fontSize: 13,
  fontWeight: 600,
  textTransform: 'none',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: '#0c1117',
  bgcolor: editorTokens.accent.main,
  '&:hover, &.Mui-focusVisible': { bgcolor: '#7ab0ff' },
  '&.Mui-disabled': { bgcolor: 'transparent', color: 'rgba(220,230,245,0.45)' },
}
