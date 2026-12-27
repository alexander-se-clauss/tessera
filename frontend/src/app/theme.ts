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
  /** Text, number and select fields. Their complete look is in the `components` of the theme below. */
  input: {
    /** Of every field with one line. */
    height: 36,
    lineHeight: 20,
    paddingX: 10,
    background: 'rgba(255,255,255,0.035)',
    border: 'rgba(255,255,255,0.07)',
    borderHover: 'rgba(255,255,255,0.18)',
    borderDisabled: 'rgba(255,255,255,0.04)',
    text: 'rgba(240,245,255,0.92)',
    label: 'rgba(220,230,245,0.62)',
    icon: 'rgba(220,230,245,0.48)',
  },
} as const

const { input, accent } = editorTokens
const errorColor = '#ff6e6a'
const inputPaddingY = (input.height - input.lineHeight) / 2
/** The label shrinks from the size of the value to 11 px. */
const labelScale = 11 / 14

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
    error: { main: errorColor },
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
    // Fields. Every text, number and select field gets its look from here, see design/components.md.
    MuiTextField: {
      defaultProps: { size: 'small', variant: 'outlined' },
    },
    MuiFormControl: {
      defaultProps: { size: 'small', variant: 'outlined' },
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          fontFamily: fontStack,
          fontSize: 14,
          fontWeight: 500,
          lineHeight: `${input.lineHeight}px`,
          // Not the one of a title around the field.
          letterSpacing: 'normal',
          color: input.text,
        },
        input: {
          fontFamily: fontStack,
          fontSize: 14,
          fontWeight: 500,
          lineHeight: `${input.lineHeight}px`,
          // The browser arrows of number fields.
          '&[type=number]': { MozAppearance: 'textfield' },
          '&[type=number]::-webkit-outer-spin-button, &[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 },
        },
      },
    },
    MuiOutlinedInput: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          height: input.height,
          borderRadius: editorTokens.radius.control,
          backgroundColor: input.background,
          transition: 'box-shadow 150ms',
          '&.MuiInputBase-multiline': { height: 'auto', padding: `${inputPaddingY}px ${input.paddingX}px` },
          '&.MuiInputBase-adornedStart': { paddingLeft: input.paddingX },
          '&.MuiInputBase-adornedEnd': { paddingRight: input.paddingX },
          // The order matters: a later state wins over an earlier one.
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: input.borderHover },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderWidth: 1, borderColor: accent.main },
          '&.Mui-focused': { boxShadow: `0 0 0 3px ${accent.glow}` },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: errorColor },
          '&.Mui-disabled .MuiOutlinedInput-notchedOutline': { borderColor: input.borderDisabled },
        },
        input: {
          height: input.lineHeight,
          padding: `${inputPaddingY}px ${input.paddingX}px`,
          '&.MuiInputBase-inputMultiline': { height: 'auto', padding: 0 },
          '&.MuiInputBase-inputAdornedStart': { paddingLeft: 0 },
          '&.MuiInputBase-inputAdornedEnd': { paddingRight: 0 },
        },
        notchedOutline: {
          borderColor: input.border,
          padding: '0 6px',
          '& legend': { fontSize: 11, letterSpacing: '0.04em' },
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        // As high as the text of a text field, also with an icon in the value.
        select: { '&&': { minHeight: input.lineHeight, paddingRight: 30 } },
        icon: { right: 6, fontSize: 20, color: input.icon },
      },
    },
    MuiAutocomplete: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: {
          // Chips can need several lines.
          '& .MuiOutlinedInput-root.MuiAutocomplete-inputRoot': { height: 'auto', minHeight: input.height, padding: `4px ${input.paddingX - 4}px` },
          '& .MuiOutlinedInput-root.MuiInputBase-sizeSmall.MuiAutocomplete-inputRoot .MuiAutocomplete-input': { padding: 4 },
        },
        tag: { height: 24, margin: 2 },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: 14,
          fontWeight: 500,
          lineHeight: `${input.lineHeight}px`,
          color: input.label,
          '&.Mui-focused': { color: accent.main },
          '&.Mui-error': { color: errorColor },
        },
        outlined: {
          '&&': { transform: `translate(${input.paddingX}px, ${inputPaddingY}px) scale(1)` },
          '&&.MuiInputLabel-shrink': {
            maxWidth: `calc(${100 / labelScale}% - 28px)`,
            transform: `translate(${input.paddingX + 2}px, -8px) scale(${labelScale})`,
            letterSpacing: '0.04em',
          },
        },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: {
          margin: '4px 0 0',
          fontSize: 12,
          lineHeight: 1.35,
          color: '#718095',
          '&.Mui-error': { color: errorColor },
        },
        contained: { marginLeft: 0, marginRight: 0 },
      },
    },
    MuiCheckbox: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        root: { padding: 4, '&:not(.Mui-checked, .Mui-disabled)': { color: input.icon } },
      },
    },
    MuiSwitch: {
      defaultProps: { size: 'small' },
    },
    MuiSlider: {
      defaultProps: { size: 'small' },
    },
    MuiFormControlLabel: {
      styleOverrides: {
        // The box of a checkbox starts at the edge of the fields above it.
        root: { gap: 4, marginLeft: -6, marginRight: 0 },
        labelPlacementStart: { minHeight: input.height, gap: 16, marginLeft: 0, justifyContent: 'space-between' },
        label: { minWidth: 0, fontSize: 14 },
      },
    },
    MuiToggleButtonGroup: {
      defaultProps: { size: 'small' },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          height: editorTokens.control.heightCompact,
          padding: '0 12px',
          gap: 6,
          fontFamily: 'inherit',
          fontSize: 12,
          textTransform: 'none',
          borderColor: 'rgba(255,255,255,0.10)',
          color: editorTokens.text.muted,
          '&.Mui-selected': { color: accent.main, backgroundColor: accent.glow },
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
