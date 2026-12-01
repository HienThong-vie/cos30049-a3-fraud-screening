/**
 * Design tokens as JavaScript values (colours, fonts, layout sizes) for code that cannot read CSS
 * variables, mainly the Plotly charts. They mirror the custom properties in src/index.css, which
 * the components use; a test checks that the two stay identical. Values come from the T16 style
 * guide (.a3/design/style-guide-t16.md). Serves NFR005 (contrast of at least 4.5:1 for text pairs).
 */

/** Colour tokens. `review` is the ochre "Needs review" family; `below` is the warm-grey one. */
export const T = {
  primary: '#1A1917',
  primaryHover: '#34322E',
  primaryTint: '#F6F1E6',
  ink: '#1A1917',
  ink2: '#44423D',
  ink3: '#6A6862',
  canvas: '#FAFAF8',
  surface: '#FFFFFF',
  subtle: '#F2F1ED',
  line: '#E7E5E0',
  lineStrong: '#D3D0C8',
  fieldBorder: '#8A877F',
  disabled: '#9C9992',
  review: { fg: '#7C4A03', bg: '#FBF3E2', border: '#E3C27E', solid: '#A16207' },
  below: { fg: '#3D3B37', bg: '#F2F1ED', border: '#D3D0C8', solid: '#5F5D57' },
  error: { fg: '#9F2F2D', bg: '#FDEFEE', border: '#F1C7C4', solid: '#B42318' },
  healthOk: '#1E7A3C',
  chartGrid: '#EFEDE8',
};

/** Font stacks. Geist for text, Geist Mono for scores, thresholds, IDs and counts. */
export const SANS = '"Geist Variable", system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = '"Geist Mono Variable", ui-monospace, Menlo, Consolas, monospace';
/** Editorial serif used for page titles and the headline score. */
export const DISPLAY = '"Instrument Serif", Georgia, "Times New Roman", serif';

/** Layout sizes in px. */
export const LAYOUT = {
  topBarHeight: 64,
  bottomNavHeight: 64,
  sidebarWidth: 232,
  contentMaxWidth: 1200,
  drawerWidth: 440,
};
