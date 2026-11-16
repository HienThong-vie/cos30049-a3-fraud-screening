/**
 * Page header: the single h1 of each screen plus a one-line description. The h1 takes focus
 * on route change (see AppShell), so it has tabIndex -1 (NFR005).
 */
import { Box, Typography } from '@mui/material';

import { T } from '../theme/tokens.js';

/**
 * @param {object} props
 * @param {string} props.title Page title (h1).
 * @param {string} [props.description] Short description under the title.
 * @param {import('react').ReactNode} [props.action] Optional action, e.g. a primary button.
 * @returns {JSX.Element} The header.
 */
export default function PageHeader({ title, description, action }) {
  return (
    <Box sx={{ mb: 3, display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
      <Box sx={{ flex: '1 1 280px', minWidth: 0 }}>
        <Typography variant="h1" component="h1" tabIndex={-1} sx={{ outline: 'none' }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body1" sx={{ color: T.ink2, mt: 0.5 }}>{description}</Typography>
        )}
      </Box>
      {action}
    </Box>
  );
}
