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

export const stateInlineFieldSx = {
  ...inspectorFieldSx,
  '& .MuiInputBase-root': {
    height: 34,
    color: 'rgba(240,245,255,0.9)',
    fontSize: 14,
    fontWeight: 500,
  },
  '& .MuiInputBase-input': {
    fontSize: 14,
    color: 'rgba(240,245,255,0.9)',
    py: 0.45,
  },
}

export const stateOffsetFieldSx = {
  ...inspectorFieldSx,
  flex: '0 0 54px',
  width: 54,
  '& .MuiInputBase-root': {
    height: 34,
    color: 'rgba(240,245,255,0.9)',
    fontSize: 13,
    fontWeight: 500,
  },
  '& .MuiInputBase-input': {
    fontSize: 13,
    color: 'rgba(240,245,255,0.9)',
    py: 0.45,
    textAlign: 'right',
  },
  '& .MuiInputLabel-root': {
    fontSize: 10,
    color: 'rgba(220,230,245,0.56)',
    letterSpacing: '0.04em',
  },
}

export const inspectorSelectSx = {
  '& .MuiSelect-select': {
    fontSize: 14,
    fontWeight: 500,
    color: 'rgba(240,245,255,0.9)',
    py: 0.75,
  },
  '&:before': {
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  '&:hover:not(.Mui-disabled):before': {
    borderBottomColor: 'rgba(255,255,255,0.22)',
  },
  '&:after': {
    borderBottomColor: '#5d9eff',
  },
  '& .MuiSvgIcon-root': {
    color: 'rgba(220,230,245,0.48)',
  },
}

export const stateCollisionSelectSx = {
  ...inspectorSelectSx,
  '& .MuiSelect-select': {
    fontSize: 14,
    fontWeight: 500,
    color: 'rgba(240,245,255,0.9)',
    py: 0.75,
    minWidth: 112,
    whiteSpace: 'nowrap',
  },
}

export const miniActionSx = {
  height: 30,
  px: 1.25,
  fontSize: 12,
  textTransform: 'none',
  borderRadius: '4px',
  color: '#8b949e',
  background: 'transparent',
  border: '1px solid rgba(255,255,255,0.07)',
  '&:hover': {
    background: 'rgba(255,255,255,0.04)',
    borderColor: 'rgba(255,255,255,0.1)',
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

export function pixelModeButtonSx(active: boolean) {
  return {
    width: 32,
    height: 32,
    borderRadius: '4px',
    color: active ? '#d8ecff' : '#8b949e',
    background: active ? 'rgba(77,156,255,0.16)' : 'transparent',
    border: active ? '1px solid rgba(77,156,255,0.45)' : '1px solid rgba(255,255,255,0.07)',
    '&:hover': {
      background: active ? 'rgba(77,156,255,0.22)' : 'rgba(255,255,255,0.04)',
      borderColor: active ? 'rgba(77,156,255,0.55)' : 'rgba(255,255,255,0.1)',
    },
  } as const
}
