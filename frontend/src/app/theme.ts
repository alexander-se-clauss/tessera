import { createTheme } from '@mui/material/styles'

export const fontStack = '"Inter", "SF Pro Display", "Segoe UI", sans-serif'

export const editorTokens = {
  /** The only accent color: selected, active, focused or editable. */
  accent: {
    main: '#5d9eff',
    glow: 'rgba(93,158,255,0.14)',
    soft: 'rgba(93,158,255,0.22)',
    border: 'rgba(93,158,255,0.35)',
  },
  background: {
    app: `
      radial-gradient(circle at 50% 20%, rgba(92,126,176,0.18), transparent 36%),
      radial-gradient(circle at 80% 10%, rgba(86,144,234,0.1), transparent 30%),
      linear-gradient(180deg, #222c38 0%, #1d2834 45%, #18222d 100%)
    `,
    /** Pages outside the editor. */
    page: `
      radial-gradient(circle at 50% 20%, rgba(67,96,140,0.16), transparent 34%),
      radial-gradient(circle at 80% 10%, rgba(60,120,220,0.08), transparent 28%),
      linear-gradient(180deg, #151b23 0%, #10161d 45%, #0c1117 100%)
    `,
    primaryButton: 'linear-gradient(180deg, #6eafff, #4f91ee)',
    dialog: `
      radial-gradient(circle at 28% 0%, rgba(93,158,255,0.14), transparent 28%),
      linear-gradient(180deg, #151b23 0%, #10161d 46%, #0c1117 100%)
    `,
    panel: 'linear-gradient(180deg, rgba(24,31,42,0.62), rgba(15,20,28,0.52))',
    menu: 'linear-gradient(180deg, rgba(24,31,42,0.96), rgba(15,20,28,0.94))',
    toolbar: 'linear-gradient(180deg, rgba(34,42,54,0.82), rgba(22,28,38,0.72))',
    hover: 'rgba(255,255,255,0.055)',
    soft: 'rgba(255,255,255,0.035)',
    dim: 'rgba(255,255,255,0.025)',
    active: 'rgba(255,255,255,0.08)',
  },
  border: {
    subtle: '1px solid rgba(255,255,255,0.04)',
    default: '1px solid rgba(255,255,255,0.06)',
    strong: '1px solid rgba(255,255,255,0.09)',
    // Raw color values for use in `borderColor`, `outlineColor`, etc.
    colorSubtle: 'rgba(255,255,255,0.04)',
    colorDefault: 'rgba(255,255,255,0.06)',
    colorMid: 'rgba(255,255,255,0.07)',
    colorStrong: 'rgba(255,255,255,0.09)',
  },
  // Flat solid surface colors used for panels, canvas, toolbars, etc.
  surface: {
    panel: '#111922',    // sidebars, inspector, tree panel
    canvas: '#121a23',   // center editor canvas area
    deep: '#0e141b',     // viewport / below-canvas layer
    body: '#0f151d',     // main editor body wrapper
    toolbar: '#121b26',  // top bar, toolbar strip, menu bar
  },
  // Named text colors used across editor components
  text: {
    primary: '#d6dee8',
    muted: '#8f9baa',
    faint: '#667383',
    accent: '#5d9eff',
  },
  radius: {
    control: 10,
    row: 12,
    viewport: 16,
    panel: 22,
    dialog: 24,
    floating: 999,
  },
  shadow: {
    panel: '0 20px 60px rgba(0,0,0,0.26)',
    menu: '0 18px 48px rgba(0,0,0,0.38)',
    dialog: '0 30px 100px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.04)',
    toolbar: '0 16px 45px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.05)',
    primaryButton: '0 8px 22px rgba(73,145,238,0.25)',
  },
  // Shared interactive-control sizing (dialog footer buttons, compact toolbar controls).
  control: {
    height: 34,
    heightCompact: 30,
    radius: 5,
  },
} as const

export const editorTheme = createTheme({
  typography: {
    fontFamily: fontStack,
    fontSize: 14,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 600,
    h4: {
      fontSize: '1.75rem',
      fontWeight: 600,
      lineHeight: 1.15,
      letterSpacing: '-0.03em',
    },
    h5: {
      fontSize: '1.375rem',
      fontWeight: 600,
      lineHeight: 1.2,
      letterSpacing: '-0.02em',
    },
    h6: {
      fontSize: '1rem',
      fontWeight: 500,
      lineHeight: 1.35,
    },
    subtitle1: {
      fontSize: '0.9375rem',
      fontWeight: 500,
      lineHeight: 1.4,
    },
    subtitle2: {
      fontSize: '0.8125rem',
      fontWeight: 500,
      lineHeight: 1.4,
    },
    body1: {
      fontSize: '0.875rem',
      fontWeight: 400,
      lineHeight: 1.5,
    },
    body2: {
      fontSize: '0.8125rem',
      fontWeight: 400,
      lineHeight: 1.5,
    },
    button: {
      fontSize: '0.875rem',
      fontWeight: 600,
      lineHeight: 1.2,
      letterSpacing: '0',
      textTransform: 'none',
    },
    overline: {
      fontSize: '0.75rem',
      fontWeight: 600,
      lineHeight: 1.35,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
    },
  },
  shape: {
    borderRadius: editorTokens.radius.control,
  },
  palette: {
    mode: 'dark',
    background: {
      default: '#0b1016',
      paper: '#131a23',
    },
    divider: 'rgba(166, 182, 202, 0.14)',
    primary: {
      main: editorTokens.accent.main,
      light: '#1f3652',
      dark: '#d6e7ff',
    },
    warning: { main: '#ffb347', light: '#5d4218' },
    success: { main: '#88c759', light: '#26361a' },
    error: { main: '#ff6e6a' },
    text: {
      primary: '#eef4ff',
      secondary: '#b0bccb',
      disabled: '#718095',
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          fontFamily: fontStack,
          fontSize: '14px',
          lineHeight: 1.5,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: 'none',
          borderBottom: '0.5px solid rgba(166,182,202,0.14)',
          backgroundImage: 'none',
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: 'rgba(166,182,202,0.14)',
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: {
          fontSize: '0.875rem',
          padding: '6px 10px',
          fontFamily: 'inherit',
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          fontSize: '0.875rem',
          padding: '7px 14px',
          textTransform: 'none',
          fontFamily: 'inherit',
          border: '0.5px solid transparent',
          color: '#b0bccb',
          '&.Mui-selected': {
            backgroundColor: '#1b2633',
            borderColor: 'rgba(166,182,202,0.18)',
            fontWeight: 600,
            color: '#eef4ff',
          },
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          fontSize: '0.875rem',
          fontWeight: 600,
          fontFamily: fontStack,
          textTransform: 'none',
        },
      },
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          fontFamily: fontStack,
          fontSize: '0.875rem',
          fontWeight: 500,
        },
        input: {
          fontFamily: fontStack,
          fontSize: '0.875rem',
          fontWeight: 500,
          lineHeight: 1.45,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: editorTokens.surface.body,
          color: '#e6edf3',
          borderRadius: `${editorTokens.radius.dialog}px`,
          border: editorTokens.border.default,
          boxShadow: editorTokens.shadow.dialog,
          backgroundImage: editorTokens.background.dialog,
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontSize: 28,
          fontWeight: 600,
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          padding: '16px 24px 12px',
          display: 'flex',
          alignItems: 'center',
          color: 'rgba(240,245,255,0.92)',
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          padding: '16px 24px',
          '&.MuiDialogContent-dividers': {
            borderColor: editorTokens.border.colorDefault,
            padding: '16px 24px',
          },
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          padding: '12px 24px 16px',
          '& .MuiButton-root': {
            textTransform: 'none',
            lineHeight: 1.2,
          },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: 11,
          fontWeight: 500,
          color: 'rgba(220,230,245,0.52)',
          letterSpacing: '0.04em',
          '&.Mui-focused': {
            color: 'rgba(220,230,245,0.58)',
          },
        },
      },
    },
    MuiInput: {
      styleOverrides: {
        underline: {
          '&:before': {
            borderBottomColor: 'rgba(255,255,255,0.12)',
          },
          '&:hover:not(.Mui-disabled):before': {
            borderBottomColor: 'rgba(255,255,255,0.22)',
          },
          '&:after': {
            borderBottomColor: 'rgba(93,158,255,0.6)',
          },
        },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: {
          fontSize: '0.75rem',
          lineHeight: 1.45,
          color: '#718095',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontSize: '0.75rem',
          fontWeight: 500,
          lineHeight: 1.35,
          fontFamily: fontStack,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
      },
    },
  },
})

export const appTheme = editorTheme
