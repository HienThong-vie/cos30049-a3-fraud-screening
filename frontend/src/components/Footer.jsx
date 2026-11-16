/**
 * Footer with the synthetic-data notice, the decision-support wording, the data credit and a
 * link to the States screen on small screens (NFR004, OOS03).
 */
import { Box, Link as MuiLink, Typography } from '@mui/material';
import { Link } from 'react-router-dom';

import { T } from '../theme/tokens.js';

/**
 * @returns {JSX.Element} The page footer.
 */
export default function Footer() {
  return (
    <Box component="footer" sx={{ mt: 4, pt: 2, borderTop: `1px solid ${T.line}` }}>
      <Typography variant="caption" sx={{ color: T.ink3, display: 'block' }}>
        BAF data: Jesus et al. 2022, CC BY-NC-SA 4.0. Synthetic data only. Decision support, not a decision.
      </Typography>
      <Typography variant="caption" sx={{ display: { xs: 'block', md: 'none' }, mt: 0.5 }}>
        <MuiLink component={Link} to="/states">States and errors</MuiLink>
      </Typography>
    </Box>
  );
}
