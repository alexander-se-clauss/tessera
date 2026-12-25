import { useState } from 'react'

/**
 * Only valid input is saved. Leaving the field shows the saved value again, and so does a change from elsewhere, for
 * example when a row is deleted and the next one takes its place.
 */
export function useDraftText(saved: string) {
  const [draft, setDraft] = useState<{ text: string; saved: string } | null>(null)
  const isEditing = draft?.saved === saved
  return {
    text: isEditing ? draft.text : saved,
    isEditing,
    /** `value` is what this input saves, or null if it is not valid. */
    setText: (text: string, value: string | null) => setDraft({ text, saved: value ?? saved }),
    reset: () => setDraft(null),
  }
}
