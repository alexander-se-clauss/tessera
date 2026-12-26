import { Tab, Tabs } from '@mui/material'
import type { ReactElement } from 'react'

type SectionTabsProps<Id extends string> = {
  /** Unique in the page. The tab of a section has the ID `<idPrefix>-tab-<id>` and its panel `<idPrefix>-section`. */
  idPrefix: string
  sections: ReadonlyArray<{ id: Id; label: string }>
  selected: Id
  /** What needs attention in a section. */
  markOf: (id: Id) => ReactElement | undefined
  onSelect: (id: Id) => void
}

/** The sections of a dialog that configures an actor. */
export function SectionTabs<Id extends string>({ idPrefix, sections, selected, markOf, onSelect }: SectionTabsProps<Id>) {
  return (
    <Tabs
      aria-label="Sections"
      value={selected}
      onChange={(_event, id: Id) => onSelect(id)}
      selectionFollowsFocus
      sx={{
        px: { xs: 1, sm: 3 }, minHeight: 36, flexShrink: 0,
        '& .MuiTab-root': { minHeight: 36, minWidth: 0, px: { xs: 1, sm: 1.5 }, textTransform: 'none', color: 'rgba(220,230,245,0.72)' },
        '& .MuiTab-root.Mui-selected': { color: '#5d9eff' },
        '& .MuiTab-root.Mui-focusVisible': { background: 'rgba(93,158,255,0.14)' },
      }}
    >
      {sections.map(({ id, label }) => (
        <Tab key={id} id={`${idPrefix}-tab-${id}`} aria-controls={selected === id ? `${idPrefix}-section` : undefined} value={id} label={label} icon={markOf(id)} iconPosition="end" />
      ))}
    </Tabs>
  )
}
