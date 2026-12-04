/**
 * Shell tests: routes render, keyboard navigation works, the 404 page, the footer notice,
 * the health indicator and the design tokens (T13, T14).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.jsx';
import { getHealth } from './api/client.js';
import { T } from './theme/tokens.js';

vi.mock('./api/client.js', () => ({ getHealth: vi.fn() }));

/** Render the app at a path inside the providers main.jsx uses. */
function renderAt(path) {
  render(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(getHealth).mockReset();
  vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: true });
});

describe('routes', () => {
  it.each([
    ['/', 'Screen a bank account application'],
    ['/assess', 'Assess an application'],
    ['/result', 'Screening result'],
    ['/result/abc123', 'Screening result'],
    ['/insights', 'Data insights'],
    ['/states', 'Demo error states'],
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
    expect(screen.getByText(/a fraud analyst makes the final decision/i, { selector: 'footer *' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Demo error states' })).toHaveAttribute('href', '/states');
    expect(screen.getByRole('navigation', { name: 'Main' }).querySelector('a[href="/states"]')).toBeNull();
    await screen.findByText('Service ready');
  });

  it('opens the history panel slot from the top bar', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByRole('heading', { name: 'Session history' })).toBeInTheDocument();
  });

  it('returns focus to the opener when a panel closes (P13-D1)', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const opener = screen.getByRole('button', { name: 'History' });
    await user.click(opener);
    await screen.findByRole('heading', { name: 'Session history' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Session history' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toHaveFocus();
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

describe('design tokens', () => {
  // Read as text: the test runner does not process CSS (css: false in vite.config.js).
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
  /** Read one custom property from the :root block of index.css. */
  const cssVar = (name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim().toLowerCase();

  it('keeps the CSS variables and the JavaScript tokens identical', () => {
    expect(cssVar('primary')).toBe(T.primary.toLowerCase());
    expect(cssVar('background')).toBe(T.canvas.toLowerCase());
    expect(cssVar('foreground')).toBe(T.ink.toLowerCase());
    expect(cssVar('muted-foreground')).toBe(T.ink3.toLowerCase());
    expect(cssVar('ink-2')).toBe(T.ink2.toLowerCase());
    expect(cssVar('input')).toBe(T.fieldBorder.toLowerCase());
    expect(cssVar('review')).toBe(T.review.solid.toLowerCase());
    expect(cssVar('review-fg')).toBe(T.review.fg.toLowerCase());
    expect(cssVar('below-fg')).toBe(T.below.fg.toLowerCase());
    expect(cssVar('error-fg')).toBe(T.error.fg.toLowerCase());
    expect(cssVar('chart-grid')).toBe(T.chartGrid.toLowerCase());
  });

  it('uses the ochre review colour, IBM Plex and 6 px controls', () => {
    expect(T.review.solid).toBe('#A16207');
    expect(css).toMatch(/--font-sans: "IBM Plex Sans"/);
    expect(css).toMatch(/--font-mono: "IBM Plex Mono"/);
    expect(cssVar('radius')).toBe('0.375rem');
  });

  it('has no gradients and no purple or indigo accents', () => {
    expect(css).not.toMatch(/gradient\(/);
    expect(css).not.toMatch(/purple|indigo|violet/);
  });
});
