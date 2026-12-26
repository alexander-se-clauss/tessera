export const sectionLabelSx = {
  fontSize: 11, fontWeight: 650, color: 'rgba(220,230,245,0.42)', letterSpacing: '0.1em', textTransform: 'uppercase', lineHeight: 1.35,
}

export const settingLabelSx = { fontSize: 13, color: 'rgba(220,230,245,0.68)' }

/** Align labels and values across the timeline and both layer tabs. */
export const settingGridSx = (trailing: 'auto' | '24px' | '' = '', labelWidth = 80) => ({
  display: 'grid',
  gridTemplateColumns: `${labelWidth}px minmax(0, 1fr) ${trailing}`,
  gap: 1,
  alignItems: 'center',
})

/** A quiet choice between a few options, with the accent color for the chosen one. */
export const choiceSx = (isChosen: boolean) => ({
  height: 32,
  px: 1.25,
  gap: 0.5,
  borderRadius: '8px',
  fontSize: 12,
  fontWeight: 500,
  color: isChosen ? '#5d9eff' : 'rgba(220,230,245,0.72)',
  background: isChosen ? 'rgba(93,158,255,0.14)' : 'rgba(255,255,255,0.03)',
  '&:hover': { background: isChosen ? 'rgba(93,158,255,0.18)' : 'rgba(255,255,255,0.06)' },
  '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '1px' },
})
