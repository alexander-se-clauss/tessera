import { Autocomplete, TextField } from '@mui/material'
import { useState } from 'react'
import { MAX_TAG_LENGTH } from '../../model/contactReactions'
import { settingFieldSx } from '../actor-settings/panelStyles'
import { MAX_IMMUNE_TAGS } from './enemyDraft'

/** Contact tags as chips. The tags of the project are suggested, but others can be entered, too. */
export function ImmuneTagsField({ value, projectTags, onChange }: { value: string[]; projectTags: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('')
  const change = (tags: string[]) => {
    onChange([...new Set(tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, MAX_IMMUNE_TAGS))
    setText('')
  }
  return (
    <Autocomplete
      multiple freeSolo disableClearable size="small"
      options={[...new Set(projectTags)].filter((tag) => !value.includes(tag))}
      value={value}
      inputValue={text}
      onInputChange={(_event, next, reason) => { if (reason === 'input') setText(next) }}
      onChange={(_event, tags) => change(tags)}
      // A tag that was typed without Enter would be lost.
      onBlur={() => { if (text.trim()) change([...value, text]) }}
      renderInput={({ slotProps, ...params }) => (
        <TextField
          {...params}
          variant="standard" placeholder={value.length === 0 ? 'None' : undefined}
          slotProps={{ ...slotProps, htmlInput: { ...slotProps.htmlInput, 'aria-label': 'Immune to contact tags', maxLength: MAX_TAG_LENGTH } }}
          sx={settingFieldSx}
        />
      )}
    />
  )
}
