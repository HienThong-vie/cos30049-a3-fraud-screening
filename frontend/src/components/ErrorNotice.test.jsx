/**
 * ErrorNotice (FR010, NFR007): each error kind gets safe text, and Retry appears only when
 * a recovery action is given.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ErrorNotice from './ErrorNotice.jsx';

describe('ErrorNotice', () => {
  it.each(['network', 'timeout', 'model_unavailable', 'server', 'unknown'])(
    'shows a title and guidance for %s without technical detail',
    (kind) => {
      render(<ErrorNotice error={{ kind, status: null, message: 'Traceback File x.py', issues: [] }} />);
      const alert = screen.getByRole('alert');
      expect(alert.textContent.length).toBeGreaterThan(20);
      expect(alert).not.toHaveTextContent(/Traceback|\.py/);
      expect(screen.queryByRole('button', { name: /^Retry/ })).toBeNull();
    },
  );

  it('calls onRetry when Retry is pressed and falls back to the generic text for a new kind', async () => {
    const onRetry = vi.fn();
    render(<ErrorNotice error={{ kind: 'validation', issues: [] }} what="score the application" onRetry={onRetry} note="Your entries are kept." />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Could not score the application/);
    expect(screen.getByRole('alert')).toHaveTextContent('Your entries are kept.');
    await userEvent.click(screen.getByRole('button', { name: /^Retry/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
