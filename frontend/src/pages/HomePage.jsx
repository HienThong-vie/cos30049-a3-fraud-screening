/**
 * Placeholder landing page. It confirms that the front end can reach the API by calling
 * GET /api/health and showing the result as text. Task T13 replaces it with the real shell.
 */
import { Box, Typography } from '@mui/material';
import { useEffect, useState } from 'react';

import { getHealth } from '../api/client.js';

/**
 * Show the app title, the synthetic-data notice and the API status.
 *
 * @returns {JSX.Element} The placeholder page.
 */
export default function HomePage() {
  // 'checking' until the first health call settles, then 'ok' or 'unavailable'.
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    // Ignore a late answer if the page has already unmounted (avoids a state update warning).
    let active = true;
    getHealth()
      .then((health) => active && setApiStatus(health.status === 'ok' ? 'ok' : 'unavailable'))
      .catch(() => active && setApiStatus('unavailable'));
    return () => {
      active = false;
    };
  }, []);

  const statusText = {
    checking: 'Checking the scoring service…',
    ok: 'Scoring service is reachable.',
    unavailable: 'Scoring service is unavailable. Start the back end and reload the page.',
  }[apiStatus];

  return (
    <Box component="main" sx={{ maxWidth: 960, mx: 'auto', px: 2, py: 4 }}>
      <Typography variant="h1" gutterBottom>
        Bank Account Opening Fraud Screening
      </Typography>
      <Typography variant="body1" gutterBottom>
        Decision support for fraud analysts. Uses synthetic BAF data only; nothing you enter is stored.
      </Typography>
      <Typography variant="body2" role="status" aria-live="polite">
        {statusText}
      </Typography>
    </Box>
  );
}
