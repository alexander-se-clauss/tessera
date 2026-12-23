import { Button } from '@mui/material'
import { ProjectList } from '../ProjectList'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx } from '../dialogButtonStyles'
import type { Project } from '../../model/types'

type LoadProjectDialogProps = {
  open: boolean
  projects: Project[]
  activeProjectId: number | null
  onClose: () => void
  onLoad: (projectId: number, projectName: string) => void
}

export function LoadProjectDialog({ open, projects, activeProjectId, onClose, onLoad }: LoadProjectDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title="Load project"
      maxWidth="sm"
      actionsJustify="flex-end"
      actions={<Button onClick={onClose} sx={dialogCancelButtonSx}>Close</Button>}
      contentSx={{ overflowY: 'auto' }}
    >
      <ProjectList
        projects={projects}
        activeProjectId={activeProjectId}
        onSelect={(project) => {
          onLoad(project.id, project.name)
          onClose()
        }}
      />
    </AppDialog>
  )
}
