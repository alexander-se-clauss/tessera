import { primaryActionSx } from '../../../app/pageStyles'

export const submitButtonSx = {
  ...primaryActionSx,
  display: 'grid',
  placeItems: 'center',
  width: '100%',
  minHeight: '41px',
  '&:disabled': {
    opacity: 0.72,
    cursor: 'default',
  },
}
