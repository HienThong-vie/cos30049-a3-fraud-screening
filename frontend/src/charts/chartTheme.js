/**
 * Shared Plotly layout and config for the insight charts (style guide section 8, chart plan
 * section 0): navy primary series, ochre fraud series, slate neutrals, hairline grid, IBM Plex.
 */
import { MONO, SANS, T } from '../theme/tokens.js';

/** Colour roles for the charts. */
export const COLORS = {
  line: T.primary,
  band: 'rgba(30,58,95,0.14)',
  fraud: T.review.solid,
  volume: 'rgba(91,102,120,0.28)',
  reference: T.ink,
  grid: T.chartGrid,
  shade: 'rgba(91,102,120,0.10)',
};

/** Plotly config: responsive, no logo, PNG export kept at 2x, selection tools and the cloud-share button removed. */
export const PLOT_CONFIG = {
  responsive: true,
  displaylogo: false,
  modeBarButtonsToRemove: ['lasso2d', 'select2d', 'sendChartToCloud'],
  toImageButtonOptions: { format: 'png', scale: 2, filename: 'fraud-screening-chart' },
};

/**
 * Plot config whose modebar "Download plot as a png" button saves a named file (T06).
 *
 * @param {string} name Short chart name, e.g. "monthly-rate".
 * @returns {object} Config for the Plot `config` prop.
 */
export function plotConfig(name) {
  // Cached so a chart gets the same object on every render and Plotly does not redraw for a "new" config.
  if (!configCache.has(name)) {
    configCache.set(name, {
      ...PLOT_CONFIG,
      toImageButtonOptions: { ...PLOT_CONFIG.toImageButtonOptions, filename: pngFileName(name) },
    });
  }
  return configCache.get(name);
}

/** @type {Map<string, object>} */
const configCache = new Map();

/**
 * @param {string} name Short chart name.
 * @returns {string} File stem such as "fraud-screening-monthly-rate" (Plotly adds ".png").
 */
export function pngFileName(name) {
  return `fraud-screening-${name}`;
}

/**
 * Build a base layout; callers pass their own axes, shapes and annotations in `extra`.
 *
 * @param {object} [extra] Layout fields to merge in.
 * @returns {object} A Plotly layout object.
 */
export function baseLayout(extra = {}) {
  return {
    autosize: true,
    height: 300,
    margin: { l: 56, r: 56, t: 16, b: 56 },
    font: { family: SANS, size: 12, color: T.ink2 },
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: '#FFFFFF',
    hoverlabel: { font: { family: MONO, size: 12 }, align: 'left' },
    legend: { orientation: 'h', y: -0.3, x: 0 },
    transition: { duration: 0 },
    ...extra,
  };
}

/**
 * Axis style shared by every chart.
 *
 * @param {string} title Axis title including the unit.
 * @param {object} [extra] Extra axis fields.
 * @returns {object} A Plotly axis object.
 */
export function axis(title, extra = {}) {
  return {
    title: { text: title, standoff: 8 },
    gridcolor: COLORS.grid,
    linecolor: T.lineStrong,
    zerolinecolor: T.lineStrong,
    ...extra,
  };
}
