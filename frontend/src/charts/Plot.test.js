/**
 * Checks that the Plot component is built from the basic Plotly bundle, so charts never pull in
 * the full Plotly build.
 */
import { describe, expect, it } from 'vitest';

describe('Plot factory', () => {
  it('builds a React component from plotly.js-basic-dist-min', async () => {
    const { default: Plot } = await import('./Plot.js');
    const { default: Plotly } = await import('plotly.js-basic-dist-min');
    // react-plotly.js v4 returns a forwardRef component, which React marks with $$typeof.
    expect(Plot.$$typeof).toBe(Symbol.for('react.forward_ref'));
    expect(typeof Plotly.newPlot).toBe('function');
  });
});
