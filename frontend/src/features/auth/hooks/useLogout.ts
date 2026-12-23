import { useAppDispatch } from '../../../app/hooks'
import { clearProjectSelection } from '../../editor/model/editorSlice'
import { authApi } from '../api/authApi'
import { clearSession } from '../model/authSlice'
import { clearStoredToken } from '../model/authStorage'

/** Ends the session. The request only removes the cookie for images, so nothing waits for it. */
export function useLogout() {
  const dispatch = useAppDispatch()

  return () => {
    clearStoredToken()
    dispatch(clearSession())
    dispatch(clearProjectSelection())
    void dispatch(authApi.endpoints.logout.initiate())
  }
}
