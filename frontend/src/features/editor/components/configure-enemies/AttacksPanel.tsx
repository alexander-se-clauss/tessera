import AddIcon from '@mui/icons-material/Add'
import DownIcon from '@mui/icons-material/ArrowDownward'
import UpIcon from '@mui/icons-material/ArrowUpward'
import { Box, Button, ButtonBase, Typography } from '@mui/material'
import { type ContactAreas, setContactArea } from '../../model/contactAreas'
import { attackProblem } from '../../model/enemyAttacks'
import type { Rect } from '../../model/itemActions'
import type { CollisionBox, EnemyAttack } from '../../model/types'
import { facingLabel } from '../../sprites/model/actionDraft'
import { ActionPreviewPanel, type PreviewMessage } from '../actor-settings/ActionPreviewPanel'
import { ContactAreaControls } from '../actor-settings/ContactAreaControls'
import { hintSx, panelSx } from '../actor-settings/panelStyles'
import { rowSx } from '../actor-settings/rowStyles'
import type { SpriteOption } from '../actor-settings/types'
import type { GroupState } from '../actor-settings/useGroups'
import { sectionLabelSx } from '../assetDialogStyles'
import { dialogSecondaryButtonSx } from '../dialogButtonStyles'
import { ProblemMark } from '../ProblemMark'
import { type AttackEntry, attackLimits, changeAttack, changeEntry, moveInList, type NewBrokenLink, newAttack } from './attackDraft'
import { AttackSettings } from './AttackSettings'
import { type EnemyGroupId, fieldId } from './enemyDraft'
import { EntrySettings } from './EntrySettings'
import { HeaderButton } from './HeaderButton'
import { SequenceTimeline } from './SequenceTimeline'
import { useAttackPreview, type AttackPreviewState } from './useAttackPreview'

/** What the panel shows. It is not part of the enemy. */
export type AttackSelection = { attackId: string | null; entryIndex: number }

type AttacksPanelProps = {
  attacks: EnemyAttack[]
  /** The first attack is shown if the selected one does not exist. */
  selection: AttackSelection
  sprite: SpriteOption
  sprites: SpriteOption[]
  collisionBox: CollisionBox
  noticesPlayer: boolean
  /** A link that has to be corrected before saving. */
  brokenLink: NewBrokenLink | null
  groups: GroupState<EnemyGroupId>
  onSelect: (selection: AttackSelection) => void
  onChange: (attacks: EnemyAttack[]) => void
  onShowSenses: () => void
  onEditSprite: () => void
}

/** The attacks of an enemy, with the preview and the settings of the selected one. */
export function AttacksPanel({ selection, ...props }: AttacksPanelProps) {
  const attack = props.attacks.find(({ id }) => id === selection.attackId) ?? props.attacks[0] ?? null
  const entryIndex = attack?.id === selection.attackId ? Math.min(selection.entryIndex, attack.sequence.length - 1) : 0
  return <AttackWorkspace key={attack?.id} {...props} attack={attack} entryIndex={entryIndex} />
}

/** Preview and inspector. They share the shown direction and step, which start again for each attack. */
function AttackWorkspace({ attacks, attack, entryIndex, sprite, sprites, collisionBox, noticesPlayer, brokenLink, groups, onSelect, onChange, onShowSenses, onEditSprite }: Omit<AttacksPanelProps, 'selection'> & { attack: EnemyAttack | null; entryIndex: number }) {
  const attackPreview = useAttackPreview({ attack, entryIndex, sprite, sprites })
  const { preview, entry, sequence, statusOf, hold } = attackPreview
  const { actions } = sprite.sprite
  const spriteIds = new Set(sprites.map(({ id }) => id))
  const index = attacks.findIndex(({ id }) => id === attack?.id)
  const missing = brokenLink?.attackId === attack?.id && brokenLink?.entryIndex === entryIndex ? brokenLink.missing : null

  const create = () => {
    const added = newAttack(attacks, actions[0])
    onChange([...attacks, added])
    onSelect({ attackId: added.id, entryIndex: 0 })
  }
  const move = (offset: -1 | 1) => onChange(moveInList(attacks, index, offset))
  const changeSelected = (changes: Partial<Omit<EnemyAttack, 'id'>>) => {
    if (attack) onChange(changeAttack(attacks, attack.id, changes))
  }
  const selectEntry = (nextIndex: number) => {
    preview.showStep(0)
    if (attack) onSelect({ attackId: attack.id, entryIndex: nextIndex })
  }
  const changeSequence = (next: AttackEntry[], nextIndex: number) => {
    changeSelected({ sequence: next })
    selectEntry(nextIndex)
  }
  const changeSelectedEntry = (next: AttackEntry) => {
    if (!attack) return
    hold()
    changeSelected({ sequence: changeEntry(attack.sequence, entryIndex, next) })
  }
  const changeAreas = (change: (areas: ContactAreas) => ContactAreas) => {
    if (entry?.type === 'action') changeSelectedEntry({ ...entry, contactAreas: change(entry.contactAreas) })
  }
  const { step, mirroredSide } = preview
  /** An area belongs to the side with the steps, so it cannot be changed on the mirrored one. */
  const changeArea = step && !mirroredSide ? (area: Rect | null) => changeAreas((areas) => setContactArea(areas, step.id, area)) : undefined

  return (
    <>
      <ActionPreviewPanel
        preview={preview} collisionBox={collisionBox} statusOf={statusOf} onEditSprite={onEditSprite}
        message={attack ? attackMessage(attackPreview, sprite.name) : actions.length === 0 ? noActionMessage(sprite.name) : { text: 'Without an attack, the enemy hurts only by touch.', isWarning: false, isSpriteToBlame: false }}
        playedStep={sequence.played ? sequence.played.step : undefined}
        onChangeArea={sequence.isPlaying ? undefined : changeArea}
      >
        {attack && (
          <SequenceTimeline
            attack={attack} entryIndex={entryIndex} actions={actions} spriteIds={spriteIds} attackPreview={attackPreview}
            onSelect={selectEntry} onChange={changeSequence}
          />
        )}
      </ActionPreviewPanel>
      <Box sx={panelSx}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flexShrink: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', height: 28, gap: 0.5 }}>
            <Typography sx={{ ...sectionLabelSx, mr: 'auto' }}>Attacks</Typography>
            {attacks.length > 1 && (
              <>
                <HeaderButton label="Move attack up" disabled={index <= 0} onClick={() => move(-1)}><UpIcon sx={{ fontSize: 16 }} /></HeaderButton>
                <HeaderButton label="Move attack down" disabled={index >= attacks.length - 1} onClick={() => move(1)}><DownIcon sx={{ fontSize: 16 }} /></HeaderButton>
              </>
            )}
            <HeaderButton
              label="New attack" hint={actions.length === 0 ? 'The sprite has no actions' : undefined}
              disabled={actions.length === 0 || attacks.length >= attackLimits.attacks} onClick={create}
            >
              <AddIcon sx={{ fontSize: 18 }} />
            </HeaderButton>
          </Box>
          {attacks.length === 0 ? (
            <>
              <Typography sx={hintSx}>An attack is a sequence of actions of the sprite and pauses, such as a windup and a strike.</Typography>
              {actions.length > 0 && <Button startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={create} sx={{ ...dialogSecondaryButtonSx, alignSelf: 'flex-start', mt: 0.5 }}>New attack</Button>}
            </>
          ) : (
            <>
              <Box role="group" aria-label="Attacks" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 176, overflowY: 'auto', scrollbarWidth: 'thin' }}>
                {attacks.map((item) => (
                  <ButtonBase
                    key={item.id} title={item.name} aria-pressed={item === attack} sx={{ ...rowSx(item === attack), flexShrink: 0 }}
                    onClick={() => onSelect({ attackId: item.id, entryIndex: 0 })}
                  >
                    <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</Box>
                    {brokenLink?.attackId === item.id ? <ProblemMark problem="correction" /> : attackProblem(item, actions, spriteIds) && <ProblemMark problem="repair" />}
                  </ButtonBase>
                ))}
              </Box>
              <Typography sx={{ ...hintSx, fontSize: 12 }}>The enemy uses the first attack in this list that is in range and has cooled down.</Typography>
              {!noticesPlayer && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography role="status" sx={{ ...hintSx, flex: 1, color: 'warning.main' }}>The enemy does not notice the player, so it never attacks.</Typography>
                  <Button onClick={onShowSenses} sx={{ ...dialogSecondaryButtonSx, flexShrink: 0 }}>Show senses</Button>
                </Box>
              )}
            </>
          )}
        </Box>
        {attack && entry && (
          <>
            <AttackSettings
              attack={attack} actions={actions} groups={groups} onChange={changeSelected}
              onDelete={() => {
                onChange(attacks.filter(({ id }) => id !== attack.id))
                onSelect({ attackId: (attacks[index + 1] ?? attacks[index - 1])?.id ?? null, entryIndex: 0 })
              }}
            />
            {/* The fields keep what is typed, so each entry needs its own ones. */}
            <EntrySettings
              key={entryIndex} entry={entry} sprite={sprite} isInvalid={missing === 'action'} groups={groups}
              onChange={changeSelectedEntry}
            />
            <Box id={fieldId('contactAreas')} tabIndex={-1} sx={{ flexShrink: 0, outline: 'none' }}>
              {missing === 'steps' && (
                <Typography role="alert" sx={{ fontSize: 12, color: 'error.main', mb: 0.5 }}>Move or remove the contact areas without a step before saving.</Typography>
              )}
              <ContactAreaControls preview={preview} groups={groups} onChangeAreas={changeAreas} onChangeArea={changeArea} />
            </Box>
          </>
        )}
      </Box>
    </>
  )
}

const noActionMessage = (spriteName: string): PreviewMessage => (
  { text: `${spriteName} has no actions. Add one to the sprite first, then use it in an attack.`, isWarning: true, isSpriteToBlame: true }
)

/** Why the attack does not start in the shown direction, or null. The inspector tells about areas without a step. */
function attackMessage({ preview: { problem, facing }, canStart }: AttackPreviewState, spriteName: string): PreviewMessage | null {
  const side = facingLabel(facing)
  const warn = (text: string, isSpriteToBlame = true): PreviewMessage => ({ text, isWarning: true, isSpriteToBlame })
  switch (problem) {
    case 'missing_sprite_action': return warn(`The chosen animation does not exist on ${spriteName}. Choose another one.`, false)
    case 'missing_held_art': return warn('The held art of this animation is missing. The attack does not start until the art is replaced in the sprite.')
    case 'missing_sequence': return warn(`This animation has no steps for “${side}”, so the attack does not start in this direction.`)
    case 'broken_mirror': return warn(`“${side}” mirrors a side without steps, so the attack does not start in this direction.`)
    default: return canStart ? null : warn(`Another action of the sequence has no steps for “${side}”, so the attack does not start in this direction.`)
  }
}
