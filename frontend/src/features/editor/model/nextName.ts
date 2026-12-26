/** "Item 3", if "Item 1" and "Item 2" exist. */
export function nextName(prefix: string, taken: Array<{ name: string }>) {
  const names = new Set(taken.map(({ name }) => name))
  let number = 1
  while (names.has(`${prefix} ${number}`)) number++
  return `${prefix} ${number}`
}
