/**
 * Tests that the /overview redirect goes to the Data and model page and keeps the query string and hash.
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import OverviewRedirect from './OverviewRedirect.jsx';

/** Print the current URL so the test can read it. */
function Where() {
  const l = useLocation();
  return <p data-testid="where">{`${l.pathname}${l.search}${l.hash}`}</p>;
}

describe('OverviewRedirect', () => {
  it('keeps search and hash', () => {
    render(
      <MemoryRouter initialEntries={['/overview?panel=chat#top']}>
        <Routes>
          <Route path="overview" element={<OverviewRedirect />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('where')).toHaveTextContent('/insights?panel=chat#top');
  });
});
