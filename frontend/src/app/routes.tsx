import type { RouteObject } from 'react-router-dom'
import App from '../App'

/** The routes are in `AppRouter`. The router itself needs only one, but must be a data router for `useBlocker`. */
export const appRoutes: RouteObject[] = [{ path: '*', element: <App /> }]
