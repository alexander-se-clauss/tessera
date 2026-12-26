import { Box, Button, Typography } from '@mui/material'
import { AppDialog } from '../../components/AppDialog'
import { dialogCancelButtonSx } from '../../components/dialogButtonStyles'
import type { AttackLoss } from '../../model/enemyAttacks'
import type { ActionLoss, ItemLoss } from '../../model/itemLinks'

export type SpriteLosses = { items: ItemLoss[]; attacks: AttackLoss[] }

type ActionLossDialogProps = {
  /** The dialog is open while there are any. */
  losses: SpriteLosses
  onKeep: () => void
  onSave: () => void
}

function lossText({ animation, facings, areas }: ActionLoss): string {
  if (animation !== null) return `The animation “${animation}” was deleted.`
  return [
    facings.length > 0 && `No steps for ${facings.join(', ')}.`,
    areas.length > 0 && `Contact areas are lost for ${areas.join(', ')}.`,
  ].filter(Boolean).join(' ')
}

/** Names the items of the player and the attacks of enemies that will do less with the changed sprite. */
export function ActionLossDialog({ losses: { items, attacks }, onKeep, onSave }: ActionLossDialogProps) {
  const owners = [items.length > 0 && 'items', attacks.length > 0 && 'enemies'].filter((owner) => owner !== false).join(' and ')
  return (
    <AppDialog
      open={owners !== ''}
      onClose={onKeep}
      title={`${owners.charAt(0).toUpperCase()}${owners.slice(1)} use what you changed`}
      maxWidth="xs"
      actions={
        <>
          <Button onClick={onKeep} sx={dialogCancelButtonSx}>Keep editing</Button>
          <Button onClick={onSave} size="small" variant="contained" color="error">Save anyway</Button>
        </>
      }
    >
      <Box component="ul" sx={{ m: 0, mb: 1.5, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1 }}>
        {items.map((loss) => (
          <Typography key={loss.item.id} component="li" sx={{ fontSize: 14 }}>
            <strong>{loss.item.name}</strong>{`: ${lossText(loss)}`}
          </Typography>
        ))}
        {attacks.map((loss) => (
          <Typography key={`${loss.enemy.id} ${loss.attack.id} ${loss.spriteActionId}`} component="li" sx={{ fontSize: 14 }}>
            <strong>{loss.enemy.name}</strong>{`, attack “${loss.attack.name}”: ${lossText(loss)}`}
          </Typography>
        ))}
      </Box>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', lineHeight: 1.5 }}>
        {items.length > 0 && 'The items stay. You can repair them in “Configure player…” under “Items & Actions”. '}
        {attacks.length > 0 && 'The attacks stay. You can repair them in “Configure Enemies…” under “Attacks”.'}
      </Typography>
    </AppDialog>
  )
}
