/**
 * Design tokens as JavaScript values (colours, fonts, layout sizes) for code that cannot read CSS
 * variables, mainly the Plotly charts. They mirror the custom properties in src/index.css, which
 * the components use; a test checks that the two stay identical.
 */

/** Colour tokens. `review` is the ochre "Needs review" family; `below` is the neutral one. */
export const T = {
  primary: '#465437',
  primaryHover: '#39442C',
  primaryTint: '#E7EAD9',
  ink: '#25271F',
  ink2: '#404239',
  ink3: '#5D6053',
  canvas: '#F8F5ED',
  surface: '#FFFDF8',
  subtle: '#F0EDE3',
  line: '#E1DCCE',
  lineStrong: '#CDC8B8',
  fieldBorder: '#7C7B6E',
  disabled: '#878779',
  review: { fg: '#7C4A03', bg: '#FBF3E2', border: '#E3C27E', solid: '#A16207' },
  below: { fg: '#404239', bg: '#F0EDE3', border: '#CDC8B8', solid: '#5D6053' },
  error: { fg: '#991B1B', bg: '#FDF2F2', border: '#F3C4C4', solid: '#B91C1C' },
  healthOk: '#15803D',
  chartGrid: '#EBE7DC',
};

/** Font stacks. Plex Sans for text, Plex Mono for scores, thresholds, IDs and counts. */
export const SANS =
  '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';

/** Layout sizes in px (style guide sections 5 and 7). */
export const LAYOUT = {
  topBarHeight: 56,
  bottomNavHeight: 60,
  sidebarWidth: 232,
  contentMaxWidth: 1280,
  drawerWidth: 420,
};
