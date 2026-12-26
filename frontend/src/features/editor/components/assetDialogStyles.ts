export const inspectorFieldSx = {
  '& .MuiInputBase-root': {
    height: 36,
    color: 'rgba(240,245,255,0.9)',
    fontSize: 14,
    fontWeight: 500,
  },
  '& .MuiInputBase-input': {
    fontSize: 14,
    color: 'rgba(240,245,255,0.9)',
    py: 0.5,
  },
  '& .MuiInputLabel-root': {
    fontSize: 11,
    color: 'rgba(220,230,245,0.56)',
    letterSpacing: '0.04em',
  },
  '& .MuiInput-underline:before': {
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  '& .MuiInput-underline:hover:not(.Mui-disabled):before': {
    borderBottomColor: 'rgba(255,255,255,0.22)',
  },
  '& .MuiInput-underline:after': {
    borderBottomColor: '#5d9eff',
  },
}

export const previewPatternSx = {
  backgroundColor: '#080c12',
  backgroundImage: `
    linear-gradient(45deg, #0d1118 25%, transparent 25%),
    linear-gradient(-45deg, #0d1118 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #0d1118 75%),
    linear-gradient(-45deg, transparent 75%, #0d1118 75%)
  `,
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
} as const

export const inspectorSx = {
  height: '100%',
  boxSizing: 'border-box',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 1.5,
  p: 2,
  borderRadius: '16px',
  bgcolor: 'rgba(255,255,255,0.035)',
}

/** Selected region in the shared source image, in image coordinates. */
export const selectedRegionSx = (zoom: number) => ({
  bgcolor: 'rgba(93,158,255,0.42)',
  boxShadow: `inset 0 0 0 ${2 / zoom}px #5d9eff`,
})

export const sectionLabelSx = {
  fontSize: 11,
  fontWeight: 650,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: 'rgba(220,230,245,0.42)',
}
