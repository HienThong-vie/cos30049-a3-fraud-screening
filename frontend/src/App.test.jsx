/**
 * Smoke tests for the app shell: the home page renders, reports the API status from
 * GET /api/health, and unknown paths fall back to the home page.
 */
import { ThemeProvider } from '@mui/material';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.jsx';
import { getHealth } from './api/client.js';
import theme from './theme/theme.js';

vi.mock('./api/client.js', () => ({ getHealth: vi.fn() }));

/**
 * Render the app at a given path inside the same providers main.jsx uses.
 *
 * @param {string} path Initial URL path.
 */
function renderAt(path) {
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('App', () => {
  beforeEach(() => {
    vi.mocked(getHealth).mockReset();
  });

  it('shows the title and a reachable service', async () => {
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: false });
    renderAt('/');
    expect(screen.getByRole('heading', { name: /fraud screening/i })).toBeInTheDocument();
    expect(await screen.findByText(/scoring service is reachable/i)).toBeInTheDocument();
  });

  it('shows a recovery hint when the service is down', async () => {
    vi.mocked(getHealth).mockRejectedValue(new Error('Network Error'));
    renderAt('/');
    expect(await screen.findByText(/start the back end and reload/i)).toBeInTheDocument();
  });

  it('sends unknown paths to the home page', async () => {
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok' });
    renderAt('/no-such-page');
    expect(screen.getByRole('heading', { name: /fraud screening/i })).toBeInTheDocument();
    await screen.findByText(/scoring service is reachable/i);
  });
});
