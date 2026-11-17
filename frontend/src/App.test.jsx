/**
 * Shell tests: routes render, keyboard navigation works, the 404 page, the footer notice,
 * the health indicator and the theme tokens (T13).
 */
import { ThemeProvider } from '@mui/material';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.jsx';
import { getHealth } from './api/client.js';
import theme from './theme/theme.js';
import { T } from './theme/tokens.js';

vi.mock('./api/client.js', () => ({ getHealth: vi.fn() }));

/** Render the app at a path inside the providers main.jsx uses. */
function renderAt(path) {
  render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getHealth).mockReset();
  vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: true });
});

describe('routes', () => {
  it.each([
    ['/', 'Dataset overview'],
    ['/assess', 'Assess an application'],
    ['/result', 'Screening result'],
    ['/result/abc123', 'Screening result'],
    ['/insights', 'Data insights'],
    ['/states', 'States and errors'],
  ])('renders %s', async (path, title) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    await screen.findByText('Service ready');
  });

  it('shows the 404 page with a way home', async () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to overview' })).toHaveAttribute('href', '/');
    await screen.findByText('Service ready');
  });
});

describe('shell', () => {
  it('has a skip link as the first tab stop and a main landmark', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
    expect(screen.getByRole('main')).toBeInTheDocument();
    await screen.findByText('Service ready');
  });

  it('navigates by keyboard and moves focus to the new h1', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const link = nav.querySelector('a[href="/assess"]');
    link.focus();
    await user.keyboard('{Enter}');
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Assess an application' });
    expect(h1).toHaveFocus();
    expect(nav.querySelector('a[href="/assess"]')).toHaveAttribute('aria-current', 'page');
  });

  it('shows the synthetic-data and decision-support wording', async () => {
    renderAt('/');
    expect(screen.getAllByText(/synthetic data only/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/decision support, not a decision/i, { selector: 'footer *' })).toBeInTheDocument();
    await screen.findByText('Service ready');
  });

  it('opens the history panel slot from the top bar', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByRole('heading', { name: 'Session history' })).toBeInTheDocument();
  });

  it('shows Retry when the service is unreachable', async () => {
    vi.mocked(getHealth).mockRejectedValue(new Error('Network Error'));
    renderAt('/');
    expect(await screen.findByText('Service unreachable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry service check' })).toBeInTheDocument();
  });

  it('flags a missing model', async () => {
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: false });
    renderAt('/');
    expect(await screen.findByText('Model unavailable')).toBeInTheDocument();
  });
});

describe('theme', () => {
  it('uses the design tokens', () => {
    expect(theme.palette.primary.main).toBe(T.primary);
    expect(theme.palette.warning.main).toBe('#A16207');
    expect(theme.palette.background.default).toBe('#F6F7F9');
    expect(theme.typography.fontFamily).toContain('IBM Plex Sans');
    expect(theme.shape.borderRadius).toBe(6);
  });
});
