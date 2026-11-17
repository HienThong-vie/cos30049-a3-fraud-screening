/**
 * Right-hand drawer used as the History panel slot (T06/D1) and the optional Chat panel slot
 * (K09); each caller supplies the body. MUI traps focus and Esc closes it.
 */
import { CloseOutlined } from '@mui/icons-material';
import { Box, Drawer, IconButton, Typography } from '@mui/material';

import { LAYOUT } from '../theme/tokens.js';

/**
 * @param {object} props
 * @param {boolean} props.open Whether the drawer is shown.
 * @param {string} props.title Heading text.
 * @param {() => void} props.onClose Close handler.
 * @param {import('react').ReactNode} props.children Panel body.
 * @param {boolean} [props.flush] True when the body manages its own padding and height (chat).
 * @returns {JSX.Element} The drawer.
 */
export default function SlotDrawer({ open, title, onClose, children, flush = false }) {
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: '100%', sm: LAYOUT.drawerWidth }, maxWidth: '100%' } }}
    >
      {/* Why: a labelled region keeps the drawer content inside a landmark for screen readers. */}
      <Box component="section" aria-label={title} sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 2, minHeight: 56, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h2" component="h2" sx={{ flex: 1 }}>{title}</Typography>
        <IconButton aria-label={`Close ${title}`} onClick={onClose}>
          <CloseOutlined />
        </IconButton>
      </Box>
      <Box sx={{ p: flush ? 0 : 2, flex: 1, minHeight: 0, overflowY: 'auto' }}>{children}</Box>
      </Box>
    </Drawer>
  );
}
