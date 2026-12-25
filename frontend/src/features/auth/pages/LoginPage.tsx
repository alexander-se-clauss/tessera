import { Box, CircularProgress, Typography } from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch } from '../../../app/hooks'
import { ProductLogo } from '../../../app/shell/ProductLogo'
import { AuthErrorBox } from '../components/AuthErrorBox'
import { AuthShell } from '../components/AuthShell'
import { AuthTabStrip } from '../components/AuthTabStrip'
import { FieldError, FieldInput, FieldLabel, PasswordField } from '../components/PasswordField'
import { FooterLink } from '../components/AuthFormElements'
import { submitButtonSx } from '../components/submitButtonStyles'
import { getAuthErrorMessage } from '../model/getAuthErrorMessage'
import { setCredentials } from '../model/authSlice'
import { writeStoredToken } from '../model/authStorage'
import { useLoginMutation } from '../../../features/auth/api/authApi'
import { editorTokens as tok } from '../../../app/theme'

export function LoginPage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [login, { isLoading }] = useLoginMutation()

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitAttempted(true)

    if (!username.trim() || !password) {
      return
    }

    try {
      const response = await login({ username, password }).unwrap()
      writeStoredToken(response.token)
      dispatch(setCredentials(response))
      navigate('/projects', { replace: true })
    } catch (loginError) {
      setError(getAuthErrorMessage(loginError))
    }
  }

  return (
    <AuthShell>
      <Box sx={{ mb: '32px' }}><ProductLogo /></Box>
      <Typography component="h2" sx={{ fontSize: '22px', fontWeight: 600, letterSpacing: '-0.02em', color: tok.text.primary, mb: '5px' }}>
        Sign in
      </Typography>
      <Typography sx={{ fontSize: '13px', color: tok.text.muted, mb: '26px' }}>
        Continue to your projects and tile maps.
      </Typography>

      <AuthTabStrip active="login" />

      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <Box>
          <FieldLabel htmlFor="login-username">Username<Box component="span" sx={{ color: tok.accent.main }}> *</Box></FieldLabel>
          <FieldInput
            id="login-username"
            type="text"
            name="username"
            value={username}
            autoComplete="username"
            autoFocus
          onChange={(value) => {
              setUsername(value)
              setError(null)
            }}
          />
          {submitAttempted && !username.trim() ? <FieldError>Username is required.</FieldError> : null}
        </Box>

        <PasswordField
          id="login-password"
          name="password"
          value={password}
          autoComplete="current-password"
          label="Password"
          error={submitAttempted && !password ? 'Password is required.' : null}
          onChange={(value) => {
            setPassword(value)
            setError(null)
          }}
        />

        {error ? <AuthErrorBox error={error} /> : null}

        <Box sx={{ mt: '4px' }}>
          <Box
            component="button"
            type="submit"
            disabled={isLoading}
            sx={submitButtonSx}
          >
            {isLoading ? <CircularProgress size={16} sx={{ color: 'inherit' }} /> : 'Sign in'}
          </Box>
        </Box>
      </Box>

      <FooterLink
        prefix="No account?"
        action="Create one →"
        href="/register"
      />
    </AuthShell>
  )
}
