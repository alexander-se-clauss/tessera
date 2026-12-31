import { FormControlLabel, Switch } from '@mui/material'
import { ResetBehaviorField } from '../components/ResetBehaviorField'
import { eventResetBehavior, isOneTimeEvent } from '../model/eventActivation'

type OneTimeFieldsProps = {
  properties: Record<string, unknown>
  onChange: (properties: Record<string, unknown>) => void
}

/** Whether an event runs only once, and when it can run again. */
export function OneTimeFields({ properties, onChange }: OneTimeFieldsProps) {
  const isOneTime = isOneTimeEvent(properties)
  return (
    <>
      <FormControlLabel
        control={<Switch checked={isOneTime} onChange={({ target }) => onChange({ ...properties, oneTime: target.checked })} />}
        label="Only once" labelPlacement="start"
        sx={{ m: 0, justifyContent: 'space-between' }}
      />
      {isOneTime && <ResetBehaviorField value={eventResetBehavior(properties)} onChange={(resetBehavior) => onChange({ ...properties, resetBehavior })} />}
    </>
  )
}
