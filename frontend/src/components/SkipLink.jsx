/**
 * "Skip to main content" link, the first tab stop on every page (NFR005, keyboard use).
 */
import { Box } from '@mui/material';

import { T } from '../theme/tokens.js';

/**
 * @returns {JSX.Element} A link that is off-screen until it receives keyboard focus.
 */
export default function SkipLink() {
  return (
    <Box
      component="a"
      href="#main"
      sx={{
        position: 'absolute', left: 8, top: -48, zIndex: 2000, px: 2, py: 1,
        bgcolor: T.primary, color: '#fff', borderRadius: 1, textDecoration: 'none',
        '&:focus': { top: 8, outline: '2px solid #fff', outlineOffset: 2 },
      }}
    >
      Skip to main content
    </Box>
  );
}
