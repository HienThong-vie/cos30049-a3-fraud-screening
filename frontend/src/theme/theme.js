/**
 * Base MUI theme with the core design tokens from the reference prototype: IBM Plex Sans,
 * navy primary, slate text and the ochre "needs review" accent. Task T01 extends it with the
 * full component styling.
 */
import { createTheme } from '@mui/material/styles';

/** Colour tokens shared by the theme and by chart code. */
export const TOKENS = {
  primary: '#1E3A5F',
  ink: '#0F172A',
  ink2: '#334155',
  canvas: '#F6F7F9',
  surface: '#FFFFFF',
  line: '#E3E7ED',
  review: '#A16207',
  error: '#B91C1C',
};

export const FONT_SANS = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

const theme = createTheme({
  palette: {
    primary: { main: TOKENS.primary, contrastText: '#fff' },
    warning: { main: TOKENS.review },
    error: { main: TOKENS.error },
    text: { primary: TOKENS.ink, secondary: TOKENS.ink2 },
    background: { default: TOKENS.canvas, paper: TOKENS.surface },
    divider: TOKENS.line,
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: FONT_SANS,
    h1: { fontSize: '1.5rem', fontWeight: 600, lineHeight: 1.3 },
    button: { textTransform: 'none', fontWeight: 500 },
  },
});

export default theme;
