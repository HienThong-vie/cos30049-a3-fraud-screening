/** About page tests (T20): the five members with photo, name and role, and the grouped Harvard credits. */
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { CREDITS, TEAM } from '../data/about.js';
import AboutPage from './AboutPage.jsx';

/** Render the page on its own (it calls no API). */
const renderPage = () => render(<MemoryRouter><AboutPage /></MemoryRouter>);

describe('About page', () => {
  it('shows each member with a described photo, the name and the role', () => {
    renderPage();
    const team = screen.getByRole('region', { name: 'The team' });
    expect(within(team).getAllByRole('listitem')).toHaveLength(5);
    TEAM.forEach(({ name, role }) => {
      expect(within(team).getByRole('img', { name: `Profile picture of ${name}` })).toBeInTheDocument();
      expect(within(team).getByText(name)).toBeInTheDocument();
      expect(within(team).getByText(role)).toBeInTheDocument();
    });
  });

  it('lists every credit under its group heading, with what it is used for', () => {
    renderPage();
    CREDITS.forEach((group) => {
      const section = screen.getByRole('region', { name: group.title });
      expect(within(section).getAllByRole('listitem')).toHaveLength(group.items.length);
      group.items.forEach((c) => expect(within(section).getByText(`Used for: ${c.use}`)).toBeInTheDocument());
    });
    expect(screen.getByRole('link', { name: /proceedings\.neurips\.cc/ })).toBeInTheDocument();
  });

  it('credits the BAF data with its licence', () => {
    renderPage();
    expect(screen.getByText(/CC BY-NC-SA 4\.0/)).toBeInTheDocument();
  });
});
