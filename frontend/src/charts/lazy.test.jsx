/**
 * Tests that a failed lazy chart import is really retried (P12): the import rejects, the boundary shows Retry, and pressing it imports again and renders the chart.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';

import ChartBoundary from './ChartBoundary.jsx';
import { lazyWithRetry } from './lazy.jsx';

describe('lazyWithRetry', () => {
  it('imports again after a failure when Retry is pressed', async () => {
    const importer = vi.fn()
      .mockRejectedValueOnce(new Error('chunk failed'))
      .mockResolvedValueOnce({ default: () => <p>Chart ready</p> });
    const Chart = lazyWithRetry(importer);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ChartBoundary what="The test chart">
        <Suspense fallback={<p>loading</p>}><Chart /></Suspense>
      </ChartBoundary>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Chart ready')).toBeInTheDocument();
    expect(importer).toHaveBeenCalledTimes(2);
  });

  it('imports only once when the first attempt works', async () => {
    const importer = vi.fn().mockResolvedValue({ default: () => <p>Fine</p> });
    const Chart = lazyWithRetry(importer);
    const { rerender } = render(<Suspense fallback={null}><Chart /></Suspense>);
    expect(await screen.findByText('Fine')).toBeInTheDocument();
    rerender(<Suspense fallback={null}><Chart /></Suspense>);
    expect(importer).toHaveBeenCalledTimes(1);
  });
});
