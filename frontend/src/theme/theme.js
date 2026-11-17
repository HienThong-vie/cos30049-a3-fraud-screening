/**
 * MUI 5 theme built from the design tokens (style guide section 9): palette, type scale,
 * flat hairline panels, focus ring and component overrides. Serves NFR005 and the UI/UX rubric.
 */
import { createTheme } from '@mui/material/styles';

import { MONO, SANS, T } from './tokens.js';

/** Re-exported so charts and older imports keep working. */
export { MONO as FONT_MONO, SANS as FONT_SANS, T as TOKENS };

const theme = createTheme({
  palette: {
    primary: { main: T.primary, dark: T.primaryHover, light: T.primaryTint, contrastText: '#fff' },
    secondary: { main: T.ink2 },
    error: { main: T.error.solid, dark: T.error.fg, light: T.error.bg },
    // "Needs review" is a warning, not an error: it uses the ochre family, never red.
    warning: { main: T.review.solid, dark: T.review.fg, light: T.review.bg },
    info: { main: T.primary },
    // Green is for service health only; it never marks an application as "safe".
    success: { main: T.healthOk },
    text: { primary: T.ink, secondary: T.ink2, disabled: T.disabled },
    background: { default: T.canvas, paper: T.surface },
    divider: T.line,
    action: { hover: 'rgba(15,23,42,0.04)', selected: T.primaryTint, focus: T.primaryTint },
    // Custom keys for status badges and charts.
    review: T.review,
    below: T.below,
  },
  shape: { borderRadius: 6 },
  spacing: 8,
  typography: {
    fontFamily: SANS,
    h1: { fontSize: '1.5rem', fontWeight: 600, lineHeight: 1.3, letterSpacing: '-0.01em' },
    h2: { fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.4 },
    h3: { fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.4 },
    body1: { fontSize: '0.9375rem', lineHeight: 1.6 },
    body2: { fontSize: '0.8125rem', lineHeight: 1.55 },
    caption: { fontSize: '0.75rem', lineHeight: 1.5 },
    overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.06em', lineHeight: 1.5 },
    button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0, fontSize: '0.875rem' },
  },
  transitions: {
    duration: {
      shortest: 120, shorter: 150, short: 200, standard: 240,
      complex: 280, enteringScreen: 200, leavingScreen: 150,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        // Why: guard against any child wider than the viewport (NFR006).
        body: { overflowX: 'hidden' },
        // Why: one visible focus ring for every keyboard-reachable element, including plain links,
        // summary elements and the Plotly modebar, not only MUI buttons (NFR005).
        ':focus-visible': { outline: `2px solid ${T.primary}`, outlineOffset: 2 },
        '.mono': { fontFamily: MONO, fontVariantNumeric: 'tabular-nums' },
        // Reduced motion: switch off transitions and smooth scrolling (NFR005).
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            transitionDuration: '0.01ms !important',
            animationDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: {
        root: { '&.Mui-focusVisible': { outline: `2px solid ${T.primary}`, outlineOffset: 2 } },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme: th }) => ({
          minHeight: 40,
          paddingInline: 14,
          [th.breakpoints.down('sm')]: { minHeight: 44 },
        }),
        sizeSmall: { minHeight: 32, paddingInline: 10, fontSize: '0.8125rem' },
        containedPrimary: { '&:hover': { backgroundColor: T.primaryHover } },
        outlined: {
          borderColor: T.lineStrong, color: T.ink, backgroundColor: T.surface,
          '&:hover': { borderColor: T.ink3, backgroundColor: T.subtle },
        },
        text: { color: T.primary, '&:hover': { backgroundColor: T.primaryTint } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: 6, color: T.ink2, width: 40, height: 40 } },
    },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiInputLabel: {
      defaultProps: { shrink: true },
      styleOverrides: {
        root: {
          color: T.ink2, fontWeight: 500,
          '&.Mui-focused': { color: T.primary }, '&.Mui-error': { color: T.ink2 },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme: th }) => ({
          backgroundColor: T.surface,
          fontSize: 16, // 16 px stops iOS zooming on focus
          fontVariantNumeric: 'tabular-nums',
          [th.breakpoints.up('md')]: { fontSize: 14 },
          '& .MuiOutlinedInput-notchedOutline': { borderColor: T.fieldBorder },
          '&:hover:not(.Mui-error):not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
            borderColor: T.ink2,
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderWidth: 2, borderColor: T.primary },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderWidth: 2, borderColor: T.error.solid },
          '&.Mui-disabled': { backgroundColor: T.subtle },
        }),
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: {
          margin: '4px 0 0', fontSize: 12, lineHeight: 1.45, color: T.ink3,
          '&.Mui-error': { color: T.error.fg },
        },
      },
    },
    MuiCheckbox: { styleOverrides: { root: { color: T.fieldBorder } } },
    MuiRadio: { styleOverrides: { root: { color: T.fieldBorder } } },
    MuiAccordion: {
      defaultProps: { disableGutters: true, elevation: 0 },
      styleOverrides: {
        root: {
          border: `1px solid ${T.line}`, borderRadius: '8px !important',
          '&:before': { display: 'none' }, overflow: 'hidden',
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: { minHeight: 52, paddingInline: 16, '&.Mui-expanded': { borderBottom: `1px solid ${T.line}` } },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none', fontWeight: 500, fontSize: 13, color: T.ink2,
          borderColor: T.lineStrong, paddingBlock: 4, paddingInline: 12, minHeight: 32,
          '&.Mui-selected': {
            backgroundColor: T.primaryTint, color: T.primary, fontWeight: 600,
            '&:hover': { backgroundColor: '#DFE7F0' },
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: T.line, fontSize: 13, fontVariantNumeric: 'tabular-nums', paddingBlock: 8 },
        head: { fontWeight: 600, fontSize: 12, color: T.ink2, backgroundColor: T.subtle },
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: { backgroundColor: T.ink, fontSize: 12, fontWeight: 400, padding: '6px 10px' },
        arrow: { color: T.ink },
      },
    },
    MuiSlider: {
      styleOverrides: {
        rail: { backgroundColor: T.lineStrong, opacity: 1 },
        thumb: {
          width: 18, height: 18, backgroundColor: '#fff', border: `2px solid ${T.primary}`,
          '&:hover, &.Mui-focusVisible': { boxShadow: `0 0 0 6px ${T.primaryTint}` },
        },
        valueLabel: { backgroundColor: T.ink, fontSize: 12 },
      },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { backgroundColor: T.line, height: 4, borderRadius: 2 }, bar: { borderRadius: 2 } },
    },
    MuiSkeleton: { defaultProps: { animation: 'wave' }, styleOverrides: { root: { backgroundColor: T.subtle } } },
    MuiDrawer: { styleOverrides: { paper: { borderLeft: `1px solid ${T.line}` } } },
    MuiBackdrop: { styleOverrides: { root: { backgroundColor: 'rgba(15,23,42,0.32)' } } },
    MuiSnackbarContent: {
      styleOverrides: { root: { backgroundColor: T.ink, color: '#E2E8F0', borderRadius: 6 } },
    },
    MuiBottomNavigationAction: {
      styleOverrides: {
        root: { color: T.ink3, '&.Mui-selected': { color: T.primary } },
        label: { fontSize: 12, '&.Mui-selected': { fontSize: 12, fontWeight: 600 } },
      },
    },
  },
});

export default theme;
