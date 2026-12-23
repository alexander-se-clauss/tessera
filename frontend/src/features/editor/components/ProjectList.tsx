import { Box, Button, List, ListItemButton, Typography } from '@mui/material'
import type { Project } from '../model/types'
import { dialogPrimaryButtonSx } from './dialogButtonStyles'

export type ProjectQuery = {
  data?: Project[]
  isFetching: boolean
  isError: boolean
  refetch: () => void
}

type ProjectListProps = {
  projectQuery: ProjectQuery
  activeProjectId?: number | null
  onSelect: (project: Project) => void
}

export function ProjectList({ projectQuery, activeProjectId, onSelect }: ProjectListProps) {
  const { data: projects, isFetching, isError, refetch } = projectQuery
  if (isError) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Typography role="alert" sx={{ fontSize: 14, color: 'text.secondary' }}>Could not load projects.</Typography>
        <Button sx={dialogPrimaryButtonSx} onClick={() => refetch()}>Retry</Button>
      </Box>
    )
  }
  if (!projects || (isFetching && projects.length === 0)) {
    return <Typography role="status" sx={{ fontSize: 14, color: 'text.secondary' }}>Loading projects…</Typography>
  }
  return projects.length === 0 ? (
    <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>No projects available yet.</Typography>
  ) : (
    <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {projects.map((project) => (
        <ListItemButton
          key={project.id}
          selected={project.id === activeProjectId}
          sx={{ px: 1.5, py: 1.25, borderRadius: 1.5, border: '1px solid', borderColor: project.id === activeProjectId ? 'primary.main' : 'divider', alignItems: 'flex-start' }}
          onClick={() => onSelect(project)}
        >
          <Box sx={{ minWidth: 0, width: '100%' }}>
            <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'text.primary' }}>{project.name}</Typography>
            <Typography sx={{ mt: 0.25, fontSize: 12, color: 'text.secondary' }}>{project.description || 'No description'}</Typography>
          </Box>
        </ListItemButton>
      ))}
    </List>
  )
}
