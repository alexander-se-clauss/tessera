/** Labels of fields and options. MUI renders the label of a select without the element `label`. */
export const LABELS = 'label, .MuiInputLabel-root'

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

/** An input with its caption beside it, as a paragraph or a label, or with the caption as its name. */
export function inputWithCaption(root: Element, caption: string): HTMLInputElement {
  const text = [...root.querySelectorAll('p, label')].find((element) => element.textContent === caption)
  const input = text ? closestWith(text, 'input')?.querySelector('input') : root.querySelector<HTMLInputElement>(`input[aria-label="${caption}"]`)
  return required(input, `input "${caption}"`)
}

/** The checkbox or switch in a label with this text. */
export function switchWithLabel(root: Element, text: string): HTMLInputElement {
  const label = [...root.querySelectorAll('label')].find((element) => element.textContent === text)
  return required(label?.querySelector<HTMLInputElement>('input'), `switch "${text}"`)
}

/** The smallest element that contains both. */
export function commonParent(first: Element, second: Element): Element {
  let parent = first
  while (!parent.contains(second)) parent = required(parent.parentElement, 'common parent')
  return parent
}

const rulesOfSheets = new WeakMap<HTMLStyleElement, CSSStyleRule[]>()

/** Emotion adds a style element for each rule and does not change it afterwards. */
function rulesOf(sheet: HTMLStyleElement): CSSStyleRule[] {
  const known = rulesOfSheets.get(sheet)
  if (known) return known
  const rules = [...sheet.sheet?.cssRules ?? []].filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
  rulesOfSheets.set(sheet, rules)
  return rules
}

/**
 * A style that the element sets itself, with `sx` or `style`. Empty if it does not.
 * `getComputedStyle` of happy-dom compares every rule of the page with the element and all its parents
 * for each property, which took a quarter of the time of the dialog tests.
 */
export function ownStyle(element: Element, property: string): string {
  const inline = (element as HTMLElement).style.getPropertyValue(property)
  if (inline) return inline
  const selectors = new Set([...element.classList].map((name) => `.${name}`))
  const values = [...document.querySelectorAll('style')]
    .flatMap(rulesOf)
    .filter((rule) => selectors.has(rule.selectorText))
    .map((rule) => rule.style.getPropertyValue(property))
  return values.findLast(Boolean) ?? ''
}
