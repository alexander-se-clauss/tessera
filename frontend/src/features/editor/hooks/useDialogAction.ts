import { useEffect, useState } from 'react'
import { requestErrorMessage } from '../model/requestErrorMessage'

/**
 * Runs an action and keeps its error until the next attempt or until `scope` changes.
 * The scope is what the error belongs to: usually whether the dialog is open, or e.g. the selected cell.
 */
export function useDialogAction(scope: unknown, failure: string) {
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
  }, [scope])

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
