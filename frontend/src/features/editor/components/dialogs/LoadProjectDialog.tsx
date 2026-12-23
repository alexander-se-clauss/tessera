import { Button } from '@mui/material'
import { ProjectList, type ProjectQuery } from '../ProjectList'
import { AppDialog } from '../AppDialog'
import { dialogCancelButtonSx } from '../dialogButtonStyles'

type LoadProjectDialogProps = {
  open: boolean
  projectQuery: ProjectQuery
  activeProjectId: number | null
  onClose: () => void
  onLoad: (projectId: number, projectName: string) => void
}

export function LoadProjectDialog({ open, projectQuery, activeProjectId, onClose, onLoad }: LoadProjectDialogProps) {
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
        projectQuery={projectQuery}
        activeProjectId={activeProjectId}
        onSelect={(project) => {
          onLoad(project.id, project.name)
          onClose()
        }}
      />
    </AppDialog>
  )
}
