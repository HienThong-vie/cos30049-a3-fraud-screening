/**
 * Tests for the shared PNG export config (T06): every chart gets a named PNG file through the
 * modebar button options.
 */
import { describe, expect, it } from 'vitest';

import { plotConfig, pngFileName } from './chartTheme.js';

describe('PNG export config', () => {
  it('names the file per chart and keeps png at 2x', () => {
    const opts = plotConfig('monthly-rate').toImageButtonOptions;
    expect(opts.filename).toBe('fraud-screening-monthly-rate');
    expect(opts.format).toBe('png');
    expect(opts.scale).toBe(2);
  });

  it('returns the same object for the same chart so Plotly does not redraw', () => {
    expect(plotConfig('category-rate')).toBe(plotConfig('category-rate'));
  });

  it('keeps the modebar and removes the selection tools', () => {
    const cfg = plotConfig('score-distribution');
    expect(cfg.displayModeBar).not.toBe(false);
    expect(cfg.modeBarButtonsToRemove).toContain('lasso2d');
    expect(pngFileName('why-this-score')).toBe('fraud-screening-why-this-score');
  });
});
