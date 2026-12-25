/** Fails with a readable message instead of an error about `null`. */
export function required<T>(element: T | null | undefined, description: string): T {
  if (!element) throw new Error(`Not found: ${description}`)
  return element
}

/** The smallest element around this one that also contains a match, e.g. the row of a label with its button. */
export function closestWith(element: Element | null | undefined, selector: string): HTMLElement | null {
  let parent = element?.parentElement ?? null
  while (parent && !parent.querySelector(selector)) parent = parent.parentElement
  return parent
}

/** The smallest element that contains both. */
export function commonParent(first: Element, second: Element): Element {
  let parent = first
  while (!parent.contains(second)) parent = required(parent.parentElement, 'common parent')
  return parent
}
