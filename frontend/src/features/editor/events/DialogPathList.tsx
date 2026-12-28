import ChevronRight from '@mui/icons-material/ChevronRight'
import { Box, ButtonBase, IconButton, Typography } from '@mui/material'
import { Fragment, useState } from 'react'
import { rowSx } from '../components/actor-settings/rowStyles'
import { sectionLabelSx } from '../components/assetDialogStyles'
import { EventTypeIcon } from '../components/EventTypeIcon'
import { GameItemIcon } from '../components/GameItemIcon'
import { InlineIcon } from '../components/IconLabel'
import type { ProjectItems } from '../components/ItemIdField'
import { ProblemMark } from '../components/ProblemMark'
import { type Dialog, type DialogProblem, hasConditions } from '../model/dialog'
import { dialogPaths } from './dialogPaths'
import { conditionText, rewardText, type TextPart } from './itemTexts'
import { stepTitle } from './stepTitle'

type Props = {
  dialog: Dialog
  selected: string
  problems: DialogProblem[]
  projectItems: ProjectItems
  onSelect: (id: string) => void
}

export function DialogPaths({ dialog, selected, problems, projectItems, onSelect }: Props) {
  const { items } = projectItems
  const { rows, detached } = dialogPaths(dialog)
  const [folded, setFolded] = useState<string[]>([])

  function follow(index: number) {
    const target = rows.find(row => row.index === index && row.kind === 'step')
    setFolded(folded.filter(id => !target?.ancestors.includes(id)))
    onSelect(dialog.nodes[index].id)
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[aria-label="Steps"] button[aria-pressed="true"]')?.focus()
    })
  }

  return (
    <Box role="group" aria-label="Steps">
      {rows.map(({ ancestors, label, index, kind, conditions, rewards }, position) => {
        if (ancestors.some(id => folded.includes(id))) return null
        const node = dialog.nodes[index]
        const title = node && stepTitle(node, index)
        const open = node && !folded.includes(node.id)
        const own = kind === 'step' && !node.choices?.length ? node : null
        const isChecked = own !== null && hasConditions(own)
        const gift = own && !isChecked ? own.rewards ?? [] : []
        const reference = kind === 'loop' || kind === 'join'
        return (
          <Box key={position}>
            {position === detached && <Typography sx={{ ...sectionLabelSx, mt: 2 }}>Unreachable steps</Typography>}
            <Box sx={{ ml: Math.min(ancestors.length, 4), py: 0.5, ...(ancestors.length && {
              borderLeft: '1px solid', borderColor: 'divider', pl: 1,
            }) }}>
              {ancestors.length > 0 && (
                <Typography sx={{ fontSize: 12, color: kind === 'missing' ? 'error.main' : 'text.secondary', overflowWrap: 'anywhere' }}>
                  ↳ {label}{kind === 'end' && ' → End'}{kind === 'missing' && ' → Missing step'}
                </Typography>
              )}
              {conditions && <Effect color="text.secondary" parts={conditionText(conditions, items)} projectItems={projectItems} />}
              {rewards.length > 0 && <Effect color="primary.main" parts={rewardText(rewards, items)} projectItems={projectItems} />}
              {position === 0 && !node && <Typography color="error">Missing start step</Typography>}
              {node && (
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  {!reference && (
                    <IconButton size="small" aria-expanded={open} aria-label={(open ? 'Collapse ' : 'Expand ') + title}
                      onClick={() => setFolded(open ? [...folded, node.id] : folded.filter(id => id !== node.id))}>
                      <ChevronRight sx={{ fontSize: 16, transform: open ? 'rotate(90deg)' : 'none' }} />
                    </IconButton>
                  )}
                  <ButtonBase aria-pressed={reference ? undefined : selected === node.id}
                    onClick={() => reference ? follow(index) : onSelect(node.id)}
                    sx={{ ...rowSx(selected === node.id), flex: 1, minWidth: 0, textAlign: 'left', overflowWrap: 'anywhere' }}>
                    <Box component="span" sx={{ flex: 1 }}>{kind === 'loop' ? 'Back to ' : kind === 'join' ? 'Go to ' : ''}{title}</Box>
                    {position === 0 && <Box component="span" sx={{ fontSize: 11, color: 'text.secondary' }}>Start</Box>}
                    {problems.some(problem => problem.nodeId === node.id) && <ProblemMark problem="correction" />}
                  </ButtonBase>
                </Box>
              )}
              {isChecked && <Effect color="text.secondary" parts={conditionText(own, items)} projectItems={projectItems} />}
              {gift.length > 0 && <Effect color="primary.main" parts={rewardText(gift, items)} projectItems={projectItems} />}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

function Effect({ parts, color, projectItems }: { parts: TextPart[]; color: string; projectItems: ProjectItems }) {
  return (
    <Typography sx={{ fontSize: 12, color, pl: 1.5, overflowWrap: 'anywhere' }}>
      {parts.map(({ text, item, isCheckpoint }, index) => (
        <Fragment key={index}>
          {item && <InlineIcon><GameItemIcon item={item} projectItems={projectItems} size={16} /></InlineIcon>}
          {isCheckpoint && <InlineIcon><EventTypeIcon type="checkpoint" /></InlineIcon>}
          {text}
        </Fragment>
      ))}
    </Typography>
  )
}
