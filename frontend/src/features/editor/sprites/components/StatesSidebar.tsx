import { Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import type { SpriteAction } from '../../model/spriteActions'
import { actionHint } from '../model/actionDraft'
import type { StateGroup } from '../model/stateGroups'
import { TAG_COLORS } from '../types/sprite'

type StatesSidebarProps = {
  groups: StateGroup[]
  activeStateId: string
  actions: SpriteAction[]
  activeActionId: string | null
  /** The sprites that held art can come from. */
  heldSpriteIds: ReadonlySet<number>
  validationErrors: Map<string, string>
  onSetActiveState: (id: string) => void
  onOpenPresetPicker: (anchorEl: HTMLElement) => void
  onDeleteState: (id: string) => void
  onSelectAction: (id: string) => void
  onDeleteAction: (id: string) => void
}

export function StatesSidebar({
  groups,
  activeStateId,
  actions,
  activeActionId,
  heldSpriteIds,
  validationErrors,
  onSetActiveState,
  onOpenPresetPicker,
  onDeleteState,
  onSelectAction,
  onDeleteAction,
}: StatesSidebarProps) {
  const rowSx = (active: boolean) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 1,
    px: 1.5,
    py: 1,
    cursor: 'pointer',
    borderRadius: '12px',
    minHeight: 36,
    background: active ? 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' : 'rgba(255,255,255,0.025)',
    '&:hover': {
      background: active ? 'rgba(93,158,255,0.15)' : 'rgba(255,255,255,0.04)',
    },
    transition: 'background 100ms',
  })

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        bgcolor: 'transparent',
        borderRight: '1px solid rgba(255,255,255,0.06)',
        pl: 2,
        pr: 1.5,
        py: 1.5,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 0.75,
          py: 0.5,
          mb: 1,
        }}
      >
        <Typography sx={{ fontSize: 11, fontWeight: 600, color: '#6a737d', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.3 }}>
          States
        </Typography>
        <Tooltip title="Add state">
          <IconButton
            size="small"
            onClick={(event) => onOpenPresetPicker(event.currentTarget)}
            sx={{ color: '#8b949e', p: 0.5, '&:hover': { color: '#e6edf3', background: 'rgba(255,255,255,0.03)' } }}
          >
            <AddIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 0.5, pr: 0.25 }}>
        {groups.map(({ name, members }, index) => {
          const selected = members.find(state => state.id === activeStateId)
          const active = activeActionId === null && !!selected
          const invalid = members.find(state => validationErrors.has(state.id))
          const state = selected ?? invalid ?? members[0]
          const grouped = members.length > 1
          const title = grouped ? name : state.name
          const deletable = !grouped && !(index === 0 && state.tag === 'idle')
          const frames = members.reduce((total, member) => total + member.frames.length, 0)
          return (
            <Box key={members[0].id} sx={{ position: 'relative', '&:hover .state-delete, .state-delete:focus-visible': { opacity: 1 } }}>
              <ButtonBase
                aria-label={`State ${title}${grouped && groups.some(other => other.members.length === 1 && other.members[0].name === title) ? ' directions' : ''}`} aria-pressed={active} onClick={() => onSetActiveState(state.id)}
                sx={{ ...rowSx(active), width: '100%', pr: 4, textAlign: 'left', '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }}
              >
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: active ? '#5d9eff' : TAG_COLORS[state.tag], flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap title={title} sx={{ fontSize: 14, color: active ? '#e6edf3' : '#abbacf' }}>{title}</Typography>
                  {grouped && <Typography component="span" sx={{ display: 'block', fontSize: 12, color: '#91a0b5' }}>{members.length} directions</Typography>}
                  {invalid && <Typography component="span" role="note" sx={{ display: 'block', fontSize: 12, color: '#ff9080' }}>
                    {grouped && invalid.name + ': '}{validationErrors.get(invalid.id)}
                  </Typography>}
                </Box>
                <Typography sx={{ fontSize: 12, color: '#91a0b5' }}>{frames}f</Typography>
              </ButtonBase>
              {deletable && (
                <Tooltip title="Delete state">
                  <IconButton
                    size="small" className="state-delete" aria-label={`Delete state ${state.name}`} onClick={() => onDeleteState(state.id)}
                    sx={{ position: 'absolute', right: 4, top: 4, opacity: 0, color: '#91a0b5', '&:hover': { color: '#e84b4a' } }}
                  >
                    <CloseIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          )
        })}

        {actions.length > 0 && (
          <Typography sx={{ fontSize: 11, fontWeight: 600, color: '#6a737d', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.3, px: 0.75, pt: 1.5 }}>
            Actions
          </Typography>
        )}
        {actions.map((action) => {
          const active = action.id === activeActionId
          const error = validationErrors.get(action.id)
          const hint = error ?? actionHint(action, heldSpriteIds)
          return (
            <Box key={action.id} sx={{ position: 'relative', '&:hover .action-delete, .action-delete:focus-visible': { opacity: 1 } }}>
              <ButtonBase
                aria-label={`Action ${action.name}`} aria-pressed={active} onClick={() => onSelectAction(action.id)}
                sx={{ ...rowSx(active), width: '100%', pr: 4, justifyContent: 'flex-start', textAlign: 'left', '&.Mui-focusVisible': { outline: '2px solid #5d9eff' } }}
              >
                <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: active ? '#388bfd' : TAG_COLORS.custom, flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography component="span" sx={{ display: 'block', fontSize: 14, fontWeight: 500, lineHeight: 1.35, color: active ? '#e6edf3' : error ? '#ff9080' : '#8b949e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {action.name}
                  </Typography>
                  {hint && <Typography component="span" sx={{ display: 'block', fontSize: 12, lineHeight: 1.35, color: error ? '#ff9080' : '#6a737d' }}>{hint}</Typography>}
                </Box>
              </ButtonBase>
              <Tooltip title="Delete action">
                <IconButton
                  size="small" className="action-delete" aria-label={`Delete action ${action.name}`} onClick={() => onDeleteAction(action.id)}
                  sx={{ position: 'absolute', right: 12, top: 12, opacity: 0, p: 0, color: '#6a737d', '&:hover': { color: '#e84b4a' } }}
                >
                  <CloseIcon sx={{ fontSize: 12 }} />
                </IconButton>
              </Tooltip>
            </Box>
          )
        })}
      </Box>

      <Typography component="div" sx={{ fontSize: 12, lineHeight: 1.45, color: 'rgba(220,230,245,0.45)', px: 0.75, pt: 1.5 }}>
        "idle" plays while the player stands. A state named "idle_left" replaces it when the player looks left. Other directions work the same way.
      </Typography>
    </Box>
  )
}
