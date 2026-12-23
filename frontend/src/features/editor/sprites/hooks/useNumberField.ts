import { useState, type ChangeEvent } from 'react'

type NumberFieldOptions = {
  value: number
  min: number
  max?: number
  onChange: (value: number) => void
}

/**
 * Keeps the typed text of a whole number until the field loses focus, so that it can be empty in between.
 * Valid numbers are applied while typing. On blur, others are limited to the range, or dropped if they are no number.
 */
export function useNumberField({ value, min, max = Infinity, onChange }: NumberFieldOptions) {
  const [text, setText] = useState<string | null>(null)

  const apply = (next: number) => {
    const allowed = Math.max(min, Math.min(max, Math.trunc(next)))
    if (allowed !== value) onChange(allowed)
  }

  return {
    inputProps: {
      value: text ?? String(value),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const typed = event.target.value
        const number = Number(typed)
        setText(typed)
        if (typed !== '' && Number.isInteger(number) && number >= min && number <= max) apply(number)
      },
      onBlur: () => {
        if (text) apply(Number(text))
        setText(null)
      },
    },
    step: (change: number) => {
      setText(null)
      apply(value + change)
    },
  }
}
