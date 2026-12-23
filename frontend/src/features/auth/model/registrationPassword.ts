export function registrationPasswordChecks(password: string) {
  return [
    { label: 'At least 8 characters', met: [...password].length >= 8 },
    { label: 'Letters and numbers', met: /\p{L}/u.test(password) && /\p{Nd}/u.test(password) },
    { label: 'At most 72 UTF-8 bytes', met: new TextEncoder().encode(password).length <= 72 },
  ]
}
