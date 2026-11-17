/**
 * Small caption shown only on narrow screens under a table that scrolls sideways, so the
 * hidden columns are discoverable (NFR006, UX).
 */
import { Typography } from '@mui/material';

import { T } from '../../theme/tokens.js';

/**
 * @returns {JSX.Element} A caption that is hidden from 600 px up.
 */
export default function ScrollHint() {
  return (
    <Typography variant="caption" sx={{ display: { xs: 'block', sm: 'none' }, color: T.ink3, mt: 0.5 }}>
      Scroll sideways to see every column.
    </Typography>
  );
}
