/** Shell tests: routes, keyboard navigation, 404, footer notice, health, assistant entry points, design tokens. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.jsx';
import { getHealth } from './api/client.js';
import { T } from './theme/tokens.js';

vi.mock('./api/client.js', () => ({ getHealth: vi.fn() }));

/** Render the app at a path inside a router. */
function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** Make every media query match so the wide layout renders (jsdom defaults to the phone layout). */
function setWideScreen() {
  window.matchMedia = (query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} });
}

afterEach(() => {
  delete window.matchMedia;
});

beforeEach(() => {
  vi.mocked(getHealth).mockReset();
  vi.mocked(getHealth).mockResolvedValue({ status: 'ok', model_loaded: true });
});

describe('routes', () => {
  it.each([
    ['/', 'Does this new account need a second look?'],
    ['/assess', 'Describe the application'],
    ['/result', 'Screening result'],
    ['/result/abc123', 'Screening result'],
    ['/assistant', 'What would you like to know?'],
    ['/insights', 'What the model learned, and how well it works'],
    ['/states', 'States and errors'],
  ])('renders %s', async (path, title) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    await screen.findByText('Service ready');
  });

  it('shows the 404 page with a way home', async () => {
    renderAt('/nope');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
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
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Describe the application' });
    expect(h1).toHaveFocus();
    expect(nav.querySelector('a[href="/assess"]')).toHaveAttribute('aria-current', 'page');
  });

  it('names the five destinations in the main navigation', async () => {
    setWideScreen();
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const names = [...nav.querySelectorAll('a')].map((a) => a.textContent.trim());
    expect(names).toEqual(['Home', 'Check an application', 'Assistant', 'Data & model', 'About']);
    expect(nav.querySelector('a[href="/"]')).toHaveAttribute('aria-current', 'page');
    await screen.findByText('Service ready');
  });

  it('marks "Check an application" as current on a result page', async () => {
    renderAt('/result');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav.querySelector('a[href="/assess"]')).toHaveAttribute('aria-current', 'page');
    await screen.findByText('Service ready');
  });

  it('uses short labels in the bottom navigation on phones', async () => {
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent.trim())).toEqual(['Home', 'Check', 'Assistant', 'Data', 'About']);
    await screen.findByText('Service ready');
  });

  it('opens the assistant drawer from the floating Ask bar', async () => {
    setWideScreen();
    const user = userEvent.setup();
    renderAt('/insights');
    await user.click(screen.getByRole('button', { name: /Ask the assistant about fraud/ }));
    expect(await screen.findByRole('heading', { name: 'Ask the assistant' })).toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeInTheDocument();
  });

  it('opens the assistant drawer with the "/" key, but not while typing', async () => {
    setWideScreen();
    const user = userEvent.setup();
    renderAt('/insights');
    await screen.findByText('Service ready');
    await user.keyboard('/');
    expect(await screen.findByRole('heading', { name: 'Ask the assistant' })).toBeInTheDocument();
    // In the drawer's question box the key types a slash instead.
    await user.keyboard('/');
    expect(screen.getByLabelText('Your question')).toHaveValue('/');
  });

  it('goes to the Assistant page with the "/" key on phones', async () => {
    const user = userEvent.setup();
    renderAt('/insights');
    await screen.findByText('Service ready');
    await user.keyboard('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'What would you like to know?' })).toBeInTheDocument();
  });

  it('hides the floating Ask bar where the page shows the assistant or the form', async () => {
    setWideScreen();
    for (const path of ['/assistant', '/result', '/assess']) {
      const { unmount } = renderAt(path);
      expect(screen.queryByRole('button', { name: /Ask the assistant about fraud/ })).toBeNull();
      await screen.findByText('Service ready');
      unmount();
    }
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

  it('returns focus to the Ask bar after its drawer closes, although the bar was re-mounted (U12-D1)', async () => {
    setWideScreen();
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: /Ask the assistant about fraud/ }));
    await screen.findByRole('heading', { name: 'Ask the assistant' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('heading', { name: 'Ask the assistant' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ask the assistant about fraud/ })).toHaveFocus();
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

  it('uses the ochre review colour, Geist, the Instrument Serif display face and 6 px controls', () => {
    expect(T.review.solid).toBe('#A16207');
    expect(css).toMatch(/--font-sans: "Geist Variable"/);
    expect(css).toMatch(/--font-mono: "Geist Mono Variable"/);
    expect(css).toMatch(/--font-display: "Instrument Serif"/);
    expect(cssVar('radius')).toBe('0.375rem');
  });

  it('has no gradients and no purple or indigo accents', () => {
    expect(css).not.toMatch(/gradient\(/);
    expect(css).not.toMatch(/purple|indigo|violet/);
  });
});
