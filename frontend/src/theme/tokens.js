/**
 * Design tokens for the fraud-screening UI (colours, fonts, layout sizes). Values come from
 * the T01 style guide, section 2. Charts and components import from here so the palette
 * lives in one place. Serves NFR005 (contrast of at least 4.5:1 for text pairs).
 */

/** Colour tokens. `review` is the ochre "Needs review" family; `below` is the neutral one. */
export const T = {
  primary: '#1E3A5F',
  primaryHover: '#162C48',
  primaryTint: '#EAF0F6',
  ink: '#0F172A',
  ink2: '#334155',
  ink3: '#5B6678',
  canvas: '#F6F7F9',
  surface: '#FFFFFF',
  subtle: '#F1F3F6',
  line: '#E3E7ED',
  lineStrong: '#C9D1DC',
  fieldBorder: '#7A8699',
  disabled: '#8A94A6',
  review: { fg: '#7C4A03', bg: '#FBF3E2', border: '#E3C27E', solid: '#A16207' },
  below: { fg: '#334155', bg: '#F1F3F6', border: '#C9D1DC', solid: '#5B6678' },
  error: { fg: '#991B1B', bg: '#FDF2F2', border: '#F3C4C4', solid: '#B91C1C' },
  healthOk: '#15803D',
  chartGrid: '#EDF0F4',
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
