import { expect, it } from 'vitest'
import { requestErrorMessage } from '../requestErrorMessage'

it.each([
  ['the reason of a rejected request', { status: 400, data: { message: 'Entry point must be inside the map' } }, 'Could not save. Entry point must be inside the map'],
  ['no details of a server error', { status: 500, data: { message: 'NullPointerException' } }, 'Could not save. Check your connection and try again.'],
  ['a hint when the server did not answer', { status: 'FETCH_ERROR', error: 'Failed to fetch' }, 'Could not save. Check your connection and try again.'],
  ['a hint for an answer without a message', { status: 404, data: '' }, 'Could not save. Check your connection and try again.'],
  ['a hint for an unknown error', undefined, 'Could not save. Check your connection and try again.'],
])('shows %s', (_, error, message) => {
  expect(requestErrorMessage('Could not save.', error)).toBe(message)
})
