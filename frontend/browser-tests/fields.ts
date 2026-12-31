import type { Page } from './chrome'

export type Field = {
  name: string
  kind: 'text' | 'number' | 'select' | 'multiline' | 'chips'
  /** Position and size of the visible frame. */
  left: number
  right: number
  top: number
  height: number
  /** Whether a part of the value or of the frame is cut off. */
  isClipped: boolean
}

/** All text, number and select fields, from top to bottom. Of an open dialog, or of the page without one. */
export const readFields = (page: Page) => page.evaluate(() => {
  const root = [...document.querySelectorAll('[role="dialog"], .MuiPopover-paper')].at(-1) ?? document.body
  const nameOf = (control: Element, input: Element) => {
    const labelled = (control.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).filter(Boolean)[0]
    const label = input.closest('.MuiFormControl-root')?.querySelector('.MuiInputLabel-root')?.textContent
    return control.getAttribute('aria-label') ?? labelled ?? label ?? input.querySelector('input')?.placeholder ?? ''
  }
  return [...root.querySelectorAll('.MuiOutlinedInput-root')].map((frame) => {
    const control = frame.querySelector<HTMLElement>('[role="combobox"]:not(input), input, textarea')!
    const box = frame.getBoundingClientRect()
    let isClipped = control.scrollWidth > control.clientWidth 
    // Several lines of chips make the field higher.
    if (frame.classList.contains('MuiAutocomplete-inputRoot') && frame.scrollHeight > Math.ceil(box.height)) isClipped = true
    // The next parent that scrolls or cuts off decides what is visible. It can scroll vertically, but not to the side.
    for (let parent = frame.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowX === 'visible') continue
      const visible = parent.getBoundingClientRect()
      if (box.left < visible.left || box.right > visible.right) isClipped = true
      break
    }
    const kind = frame.classList.contains('MuiAutocomplete-inputRoot') ? 'chips'
      : control.matches('textarea') ? 'multiline'
        : control.matches('[role="combobox"]') ? 'select'
          : control.matches('[type="number"]') ? 'number' : 'text'
    return { name: nameOf(control, frame), kind, left: box.left, right: box.right, top: box.top, height: box.height, isClipped } as Field
  }).sort((a, b) => a.top - b.top || a.left - b.left)
}) as Promise<Field[]>

/** Text fields and selects that do not get their look from the shared field style. */
export const readOtherFields = (page: Page) => page.evaluate(() => (
  [...document.querySelectorAll<HTMLElement>('input:not([type=checkbox], [type=radio], [type=range], [type=file], [aria-hidden=true]), textarea:not([aria-hidden=true]), select, [role=combobox]')]
    .filter((control) => !control.closest('.MuiOutlinedInput-root'))
    .map((control) => control.getAttribute('aria-label') ?? control.textContent ?? '')
))

/** Small buttons can be between two fields. */
const MAX_DISTANCE = 40

/** Pairs of fields that are next to each other. */
export function neighbors(fields: Field[]): Array<[Field, Field]> {
  return fields.flatMap((field, index) => fields.slice(index + 1)
    .filter((other) => Math.abs(other.top - field.top) < field.height / 2)
    .filter((other) => Math.max(other.left - field.right, field.left - other.right) < MAX_DISTANCE)
    .map((other): [Field, Field] => [field, other]))
}

/** The look of the field that has the name, as the browser computed it. */
export const readLook = (page: Page, name: string) => page.waitFor(`field "${name}"`, () => page.evaluate((name) => {
  const control = [...document.querySelectorAll<HTMLElement>('.MuiFormControl-root')]
    .find((element) => element.querySelector('.MuiInputLabel-root')?.textContent?.startsWith(name) || element.querySelector('input')?.getAttribute('aria-label') === name)
  if (!control) return null
  const frame = control.querySelector('.MuiOutlinedInput-root')!
  const outline = getComputedStyle(frame.querySelector('fieldset')!)
  return {
    height: frame.getBoundingClientRect().height,
    border: `${outline.borderTopWidth} ${outline.borderTopColor}`,
    ring: getComputedStyle(frame).boxShadow,
    text: getComputedStyle(frame.querySelector('[role="combobox"], input')!).webkitTextFillColor,
    hint: control.querySelector('.MuiFormHelperText-root')?.textContent ?? null,
  }
}, name))
