import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import type { SpriteAction } from '../../model/spriteActions'
import { actionHint } from '../model/actionDraft'
import type { StateGroup } from '../model/stateGroups'
import type { SpriteCategory } from '../types/sprite'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { sectionLabelSx } from './action/actionStyles'

type StatesSidebarProps = {
  imageControls: React.ReactNode
  category: SpriteCategory
  groups: StateGroup[]
  activeStateId: string
  actions: SpriteAction[]
  activeActionId: string | null
  /** The sprites that held art can come from. */
  heldSpriteIds: ReadonlySet<number>
  validationErrors: Map<string, string>
  onSetActiveState: (id: string) => void
  onAdd: (kind: 'state' | 'action') => void
  onDeleteState: (id: string) => void
  onSelectAction: (id: string) => void
  onDeleteAction: (id: string) => void
}

type AnimationRowProps = {
  kind: 'State' | 'Action'
  name: string
  active: boolean
  warning?: string | null
  onSelect: () => void
  onDelete?: () => void
}

function AnimationRow({ kind, name, active, warning, onSelect, onDelete }: AnimationRowProps) {
  const deleteLabel = `Delete ${kind.toLowerCase()} ${name}`
  return (
    <Box sx={{ position: 'relative', flexShrink: 0, '&:hover .delete-animation, &:focus-within .delete-animation': { opacity: 1 } }}>
      <Tooltip title={warning ?? ''} describeChild placement="right">
        <ButtonBase
          aria-label={`${kind} ${name}`} aria-pressed={active} aria-description={warning ?? undefined} onClick={onSelect}
          sx={{
            width: '100%', height: 36, borderRadius: '12px', px: 1.5, gap: 1, textAlign: 'left',
            display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 24px 16px',
            color: active ? '#e6edf3' : '#abbacf',
            background: active ? 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' : 'rgba(255,255,255,0.025)',
            '&:hover': { bgcolor: 'rgba(255,255,255,0.055)' },
            '&.Mui-focusVisible': { boxShadow: 'inset 0 0 0 1px #5d9eff' },
          }}
        >
          <Typography component="span" noWrap title={warning ? undefined : name} sx={{ fontSize: 14, fontWeight: 500 }}>{name}</Typography>
          {warning && <WarningAmberIcon sx={{ gridColumn: 3, fontSize: 16, color: '#efbf79' }} />}
        </ButtonBase>
      </Tooltip>
      {onDelete && (
        <Tooltip title={deleteLabel}>
          <IconButton
            size="small" className="delete-animation" aria-label={deleteLabel} onClick={onDelete}
            sx={{ position: 'absolute', right: 36, top: 6, p: 0.5, opacity: 0, color: 'text.secondary', '&:hover': { color: 'error.light' } }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  )
}

export function StatesSidebar({
  imageControls,
  category,
  groups,
  activeStateId,
  actions,
  activeActionId,
  heldSpriteIds,
  validationErrors,
  onSetActiveState,
  onAdd,
  onDeleteState,
  onSelectAction,
  onDeleteAction,
}: StatesSidebarProps) {
  const headingSx = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 0.5, height: 34, flexShrink: 0 }
  // Effects only play states. Actions from before the sprite became an effect are kept until they are deleted.
  const canAddActions = category === 'character'
  const heading = (kind: 'state' | 'action') => (
    <Box sx={headingSx}>
      <Typography sx={sectionLabelSx}>
        {kind === 'state' ? 'States' : 'Actions'}
      </Typography>
      {(kind === 'state' || canAddActions) && <Tooltip title={`Add ${kind}`}>
        <IconButton
          aria-label={`Add ${kind}`} size="small" onClick={() => onAdd(kind)}
          sx={{ color: 'text.secondary', p: 0.5, '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.055)' } }}
        >
          <AddIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Tooltip>}
    </Box>
  )

  const listSx = { overflowY: 'auto', scrollbarGutter: 'stable', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 0.5, px: 0.5 }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, p: 1 }}>
      <Box component="section" aria-label="Image" sx={{ minWidth: 0, mb: 1 }}>
        <Box sx={headingSx}>
          <Typography sx={sectionLabelSx}>Image</Typography>
        </Box>
        <Box sx={{ px: 0.5 }}>
          {imageControls}
        </Box>
      </Box>
      {heading('state')}
      <Box sx={listSx}>
        {groups.map(({ name, members }, index) => {
          const selected = members.find(state => state.id === activeStateId)
          const active = activeActionId === null && !!selected
          const invalid = members.find(state => validationErrors.has(state.id))
          const state = selected ?? invalid ?? members[0]
          const grouped = members.length > 1
          const title = grouped ? name : state.name
          const deletable = !grouped && (category === 'effect' ? groups.length > 1 : !(index === 0 && state.tag === 'idle'))
          const ambiguous = grouped && groups.some(other => other.members.length === 1 && other.members[0].name === title)
          const warnings = members.flatMap(member => {
            const error = validationErrors.get(member.id)
            return error ? [grouped ? `${member.name}: ${error}` : error] : []
          })
          return (
            <AnimationRow
              key={members[0].id} kind="State"
              name={ambiguous ? `${title} directions` : title} active={active} warning={warnings.join(' · ') || undefined}
              onSelect={() => onSetActiveState(state.id)}
              onDelete={deletable ? () => onDeleteState(state.id) : undefined}
            />
          )
        })}
      </Box>
      {(canAddActions || actions.length > 0) && <Box sx={{ mt: 2 }}>{heading('action')}</Box>}
      <Box sx={listSx}>
        {actions.map(action => (
          <AnimationRow
            key={action.id} kind="Action" name={action.name.trim() || 'Untitled action'}
            active={action.id === activeActionId}
            warning={validationErrors.get(action.id) ?? actionHint(action, heldSpriteIds)}
            onSelect={() => onSelectAction(action.id)} onDelete={() => onDeleteAction(action.id)}
          />
        ))}
      </Box>
    </Box>
  )
}
