import { Alert, Box } from '@mui/material'
import { Outlet, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '../hooks'
import { clearSession, selectAuthStatus, selectAuthToken, setCurrentUser, startSessionRestore } from '../../features/auth/model/authSlice'
import { clearStoredToken } from '../../features/auth/model/authStorage'
import { useGetCurrentUserQuery } from '../../features/auth/api/authApi'
import { selectRecentProjects, writeRecentProjects } from '../../features/editor/model/recentProjectsSlice'
import { SessionRestoreError } from './SessionRestoreError'

export function AppShell() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const token = useAppSelector(selectAuthToken)
  const status = useAppSelector(selectAuthStatus)
  const recentProjects = useAppSelector(selectRecentProjects)
  const { data, error, isFetching, refetch } = useGetCurrentUserQuery(undefined, {
    skip: !token,
  })

  useEffect(() => {
    if (token && status !== 'authenticated') {
      dispatch(startSessionRestore())
    }
  }, [dispatch, status, token])

  useEffect(() => {
    if (data) {
      dispatch(setCurrentUser(data))
    }
  }, [data, dispatch])

  useEffect(() => {
    writeRecentProjects(recentProjects)
  }, [recentProjects])

  const handleSignIn = () => {
    clearStoredToken()
    dispatch(clearSession())
    navigate('/login', { replace: true })
  }

  // A 401 has already cleared the session. After any other error the token may still be valid, so it is kept.
  if (token && status === 'restoring' && error && !isFetching) {
    return <SessionRestoreError onRetry={() => void refetch()} onSignIn={handleSignIn} />
  }

  return (
    <Box sx={{ minHeight: '100vh' }}>
      {token && isFetching ? (
        <Alert severity="info" sx={{ borderRadius: 0 }}>
          Restoring session...
        </Alert>
      ) : null}
      {!token || status !== 'restoring' ? <Outlet /> : null}
    </Box>
  )
}
