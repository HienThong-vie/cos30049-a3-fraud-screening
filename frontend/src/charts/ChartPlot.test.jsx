/**
 * Tests for the shared plot wrapper (P12): the debounce helper and the stable revision number
 * passed to Plotly, so unrelated re-renders do not redraw the chart.
 */
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = [];
vi.mock('./Plot.js', () => ({ default: (props) => { seen.push(props); return <div data-testid="plot" />; } }));

import { debounce } from '../utils/debounce.js';
import ChartPlot from './ChartPlot.jsx';

describe('debounce', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs once after the quiet period', () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d.call(); d.call(); d.call();
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not run after cancel', () => {
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d.call(); d.cancel();
    vi.advanceTimersByTime(500);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('ChartPlot revision', () => {
  it('keeps the revision for the same objects and bumps it for new ones', () => {
    seen.length = 0;
    const data = [{ type: 'bar' }];
    const layout = { height: 300 };
    const config = {};
    const { rerender } = render(<ChartPlot data={data} layout={layout} config={config} />);
    rerender(<ChartPlot data={data} layout={layout} config={config} />);
    const same = seen.map((p) => p.revision);
    expect(same[0]).toBe(same[1]);
    rerender(<ChartPlot data={[{ type: 'bar' }]} layout={layout} config={config} />);
    expect(seen.at(-1).revision).toBe(same[0] + 1);
    expect(seen.at(-1).style).toBe(seen[0].style); // style object is reused
  });
});
