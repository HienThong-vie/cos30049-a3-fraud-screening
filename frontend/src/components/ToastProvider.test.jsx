/**
 * Toast host tests (T08): a toast is announced in a polite status region, can be dismissed,
 * and the hook is a harmless no-op without a provider.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import useToast from '../hooks/useToast.js';
import ToastProvider from './ToastProvider.jsx';

/** Button that raises a toast. */
function Trigger() {
  const toast = useToast();
  return <button type="button" onClick={() => toast('History exported as CSV.')}>go</button>;
}

describe('ToastProvider', () => {
  it('announces the message in a polite status region and closes on request', async () => {
    const user = userEvent.setup();
    render(<ToastProvider><Trigger /></ToastProvider>);
    await user.click(screen.getByRole('button', { name: 'go' }));
    const status = await screen.findByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('History exported as CSV.');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('History exported as CSV.')).toBeNull();
  });

  it('does nothing without a provider', async () => {
    const user = userEvent.setup();
    render(<Trigger />);
    await user.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
