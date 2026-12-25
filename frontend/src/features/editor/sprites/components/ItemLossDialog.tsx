import { Box, Button, Typography } from '@mui/material'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx } from '../../components/dialogButtonStyles'
import type { ItemLoss } from '../../model/itemLinks'

type ItemLossDialogProps = {
  /** The dialog is open while there are any. */
  losses: ItemLoss[]
  onKeep: () => void
  onSave: () => void
}

function lossText({ animation, facings, areas }: ItemLoss): string {
  if (animation !== null) return `The animation “${animation}” was deleted.`
  return [
    facings.length > 0 && `No steps for ${facings.join(', ')}.`,
    areas.length > 0 && `Contact areas are lost for ${areas.join(', ')}.`,
  ].filter(Boolean).join(' ')
}

/** Names the items of the player that will do less with the changed sprite. */
export function ItemLossDialog({ losses, onKeep, onSave }: ItemLossDialogProps) {
  return (
    <AppDialog
      open={losses.length > 0}
      onClose={onKeep}
      title="Items use what you changed"
      maxWidth="xs"
      actions={
        <>
          <Button onClick={onKeep} sx={dialogCancelButtonSx}>Keep editing</Button>
          <Button onClick={onSave} size="small" variant="contained" color="error">Save anyway</Button>
        </>
      }
    >
      <Box component="ul" sx={{ m: 0, mb: 1.5, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1 }}>
        {losses.map((loss) => (
          <Typography key={loss.item.id} component="li" sx={{ fontSize: 14 }}>
            <strong>{loss.item.name}</strong>{`: ${lossText(loss)}`}
          </Typography>
        ))}
      </Box>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', lineHeight: 1.5 }}>
        The items stay. You can repair them in “Configure player…” under “Items & Actions”.
      </Typography>
    </AppDialog>
  )
}
