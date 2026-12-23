import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query'
import type { RootState } from '../store'
import { clearSession } from '../../features/auth/model/authSlice'
import { clearStoredToken } from '../../features/auth/model/authStorage'
import { clearProjectSelection } from '../../features/editor/model/editorSlice'

type ApiBaseQueryOptions = {
  baseUrl: string
}

export function createApiBaseQuery({ baseUrl }: ApiBaseQueryOptions): BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> {
  const rawBaseQuery = fetchBaseQuery({
    baseUrl,
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as RootState).auth.token

      if (token) {
        headers.set('authorization', `Bearer ${token}`)
      }

      return headers
    },
  })

  return async (args, api, extraOptions) => {
    const result = await rawBaseQuery(args, api, extraOptions)

    const status = result.error?.status
    if (status === 401) {
      clearStoredToken()
      api.dispatch(clearSession())
    }
    // 403 means that the project belongs to another user. The session is still valid, so only the project is closed.
    if (status === 401 || status === 403) {
      api.dispatch(clearProjectSelection())
    }

    return result
  }
}
