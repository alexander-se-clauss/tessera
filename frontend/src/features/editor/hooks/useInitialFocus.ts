import { useEffect, useRef } from 'react'

/**
 * Focuses a field when its dialog opens. `autoFocus` is not enough: while the dialog opens, the focus can move away again,
 * for example back to the button of a closing menu, and then goes to the dialog itself. So this waits until that is done.
 */
export function useInitialFocus(open: boolean) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => ref.current?.focus())
    return () => window.clearTimeout(timer)
  }, [open])
  return ref
}
