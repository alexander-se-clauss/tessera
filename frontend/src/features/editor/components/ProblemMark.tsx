import ErrorIcon from '@mui/icons-material/ErrorRounded'
import WarningIcon from '@mui/icons-material/WarningAmberRounded'

/** "correction" keeps the dialog from being saved. The others do not: something broke, or is not set up yet. */
export type Problem = 'correction' | 'repair' | 'no_animation'

export function ProblemMark({ problem }: { problem: Problem }) {
  return problem === 'correction'
    ? <ErrorIcon titleAccess="Needs a correction" sx={{ fontSize: 16, color: 'error.main' }} />
    : <WarningIcon titleAccess={problem === 'repair' ? 'Needs a repair' : 'No animation'} sx={{ fontSize: 16, color: 'warning.main' }} />
}
