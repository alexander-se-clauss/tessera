/** A row of a list that can be selected. */
export const rowSx = (isSelected: boolean) => ({
  minHeight: 40,
  px: 1.25,
  py: 0.5,
  gap: 1.25,
  display: 'flex',
  alignItems: 'center',
  borderRadius: '12px',
  fontSize: 13,
  color: 'rgba(240,245,255,0.92)',
  border: '1px solid',
  borderColor: isSelected ? 'rgba(93,158,255,0.28)' : 'rgba(255,255,255,0.035)',
  background: isSelected ? 'linear-gradient(90deg, rgba(93,158,255,0.20), rgba(93,158,255,0.08))' : 'rgba(255,255,255,0.025)',
  '&:hover': { background: isSelected ? 'linear-gradient(90deg, rgba(93,158,255,0.24), rgba(93,158,255,0.12))' : 'rgba(255,255,255,0.055)' },
  '&.Mui-focusVisible': { outline: '2px solid #5d9eff', outlineOffset: '-2px' },
})
