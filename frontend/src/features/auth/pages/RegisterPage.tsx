import { Box, CircularProgress, Typography } from '@mui/material'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch } from '../../../app/hooks'
import { ProductLogo } from '../../../app/shell/ProductLogo'
import { AuthErrorBox } from '../components/AuthErrorBox'
import { AuthShell } from '../components/AuthShell'
import { AuthTabStrip } from '../components/AuthTabStrip'
import { FieldError, FieldInput, FieldLabel } from '../components/PasswordField'
import { FooterLink } from '../components/AuthFormElements'
import { submitButtonSx } from '../components/submitButtonStyles'
import { PasswordRequirements } from '../components/PasswordRequirements'
import { registrationPasswordChecks } from '../model/registrationPassword'
import { getAuthErrorMessage } from '../model/getAuthErrorMessage'
import { setCredentials } from '../model/authSlice'
import { writeStoredToken } from '../model/authStorage'
import { useRegisterMutation } from '../../../features/auth/api/authApi'
import { editorTokens as tok } from '../../../app/theme'

export function RegisterPage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [register, { isLoading }] = useRegisterMutation()

  const checks = registrationPasswordChecks(password)
  const validPassword = checks.every(check => check.met)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitAttempted(true)

    if (!username.trim() || !validPassword || password !== confirmPassword) {
      return
    }

    try {
      const response = await register({ username, password }).unwrap()
      writeStoredToken(response.token)
      dispatch(setCredentials(response))
      navigate('/dashboard', { replace: true })
    } catch (registerError) {
      setError(getAuthErrorMessage(registerError))
    }
  }

  return (
    <AuthShell>
      <Box sx={{ mb: '32px' }}><ProductLogo /></Box>
      <Typography component="h2" sx={{ fontSize: '22px', fontWeight: 600, letterSpacing: '-0.02em', color: tok.text.primary, mb: '5px' }}>
        Create account
      </Typography>
      <Typography sx={{ fontSize: '13px', color: tok.text.muted, mb: '26px' }}>
        Start building your first tile world.
      </Typography>

      <AuthTabStrip active="register" />

      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <Box>
          <FieldLabel htmlFor="register-username">Username<Box component="span" sx={{ color: tok.accent.main }}> *</Box></FieldLabel>
          <FieldInput
            id="register-username"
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

        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <Box>
            <FieldLabel htmlFor="register-password">Password<Box component="span" sx={{ color: tok.accent.main }}> *</Box></FieldLabel>
            <FieldInput
              id="register-password"
              type="password"
              name="password"
              value={password}
              autoComplete="new-password"
              onChange={(value) => {
                setPassword(value)
                setError(null)
              }}
            />
            {submitAttempted && !validPassword ? <FieldError>Meet all password requirements.</FieldError> : null}
          </Box>

          <Box>
            <FieldLabel htmlFor="register-confirm">Confirm<Box component="span" sx={{ color: tok.accent.main }}> *</Box></FieldLabel>
            <FieldInput
              id="register-confirm"
              type="password"
              name="confirmPassword"
              value={confirmPassword}
              autoComplete="new-password"
              onChange={(value) => {
                setConfirmPassword(value)
                setError(null)
              }}
            />
            {submitAttempted && password !== confirmPassword ? <FieldError>Passwords must match.</FieldError> : null}
          </Box>
        </Box>

        <PasswordRequirements checks={checks} />

        {error ? <AuthErrorBox error={error} /> : null}

        <Box sx={{ mt: '4px' }}>
          <Box component="button" type="submit" disabled={isLoading} sx={submitButtonSx}>
            {isLoading ? <CircularProgress size={16} sx={{ color: 'inherit' }} /> : 'Create account →'}
          </Box>
        </Box>
      </Box>

      <FooterLink
        prefix="Already have an account?"
        action="Sign in →"
        href="/login"
      />
    </AuthShell>
  )
}
