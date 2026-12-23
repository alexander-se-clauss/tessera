import { useEffect, useState } from 'react'
import { requestErrorMessage } from '../model/requestErrorMessage'

/** Runs the action of a dialog and keeps its error until the next attempt or until the dialog is closed. */
export function useDialogAction(isOpen: boolean, failure: string) {
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
  }, [isOpen])

  const run = async (action: () => Promise<void>) => {
    setError(null)
    try {
      await action()
    } catch (reason) {
      setError(requestErrorMessage(failure, reason))
    }
  }

  return { error, run }
}
