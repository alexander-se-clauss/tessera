import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { IconButton, InputAdornment, TextField } from '@mui/material'
import { useState, type ReactNode } from 'react'

type AuthFieldProps = {
  id: string
  name: string
  label: string
  type?: 'text' | 'password'
  value: string
  autoComplete: string
  autoFocus?: boolean
  error?: string | null
  endAdornment?: ReactNode
  onChange: (value: string) => void
}

/** A field that must be filled in. The page checks it, so the browser does not block the form with its own message. */
export function AuthField({ error, endAdornment, onChange, ...props }: AuthFieldProps) {
  return (
    <TextField
      {...props}
      fullWidth
      error={Boolean(error)}
      helperText={error}
      onChange={({ target }) => onChange(target.value)}
      slotProps={{ inputLabel: { required: true }, input: { endAdornment } }}
    />
  )
}

/** A password that can be shown. */
export function PasswordField(props: Omit<AuthFieldProps, 'type' | 'endAdornment'>) {
  const [showPassword, setShowPassword] = useState(false)
  const Icon = showPassword ? VisibilityOffIcon : VisibilityIcon
  return (
    <AuthField
      {...props}
      type={showPassword ? 'text' : 'password'}
      endAdornment={
        <InputAdornment position="end">
          <IconButton size="small" edge="end" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((current) => !current)}>
            <Icon sx={{ fontSize: 16 }} />
          </IconButton>
        </InputAdornment>
      }
    />
  )
}
