export function getAuthErrorMessage(error: unknown) {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const { status } = error
    if (status === 401) return 'Incorrect username or password.'
    if (status === 409) return 'That username is already taken.'
  }
  return 'Could not reach the server. Please try again.'
}
