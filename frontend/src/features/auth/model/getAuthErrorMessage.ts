export function getAuthErrorMessage(error: unknown) {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const { status } = error
    if (status === 400) {
      const data = 'data' in error ? error.data : null
      if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string' && data.message.trim()) {
        return data.message
      }
      return 'Check your username and password and try again.'
    }
    if (status === 401) return 'Incorrect username or password.'
    if (status === 409) return 'That username is already taken.'
  }
  return 'Could not reach the server. Please try again.'
}
