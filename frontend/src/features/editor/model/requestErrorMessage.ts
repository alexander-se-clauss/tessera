/** Says what failed, and why if the server rejected the request with a reason. */
export function requestErrorMessage(failure: string, error: unknown) {
  const { status, data } = (error ?? {}) as { status?: unknown; data?: { message?: unknown } | string | null }
  const isRejected = typeof status === 'number' && status >= 400 && status < 500
  const reason = typeof data === 'object' && data !== null ? data.message : null
  if (isRejected && typeof reason === 'string' && reason) return `${failure} ${reason}`
  return `${failure} Check your connection and try again.`
}
