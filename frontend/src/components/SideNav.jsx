/**
 * Desktop sidebar (900 px and up): the "Workflow" group plus the "Reference" group.
 * Serves the navigation and keyboard requirements (NFR005).
 */
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import { NavLink } from 'react-router-dom';

import { LAYOUT, T } from '../theme/tokens.js';
import { REFERENCE_ITEM, WORKFLOW_ITEMS } from './navItems.js';

/**
 * @param {{to: string, label: string, Icon: object, end?: boolean}} props One nav entry.
 * @returns {JSX.Element} A link styled as a list item; the active route gets aria-current.
 */
function Item({ to, label, Icon, end }) {
  return (
    <ListItemButton
      component={NavLink}
      to={to}
      end={end}
      sx={{
        borderRadius: 1, minHeight: 40, color: T.ink2,
        '&.active': { bgcolor: T.primaryTint, color: T.primary, fontWeight: 600 },
      }}
    >
      <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
        <Icon aria-hidden fontSize="small" />
      </ListItemIcon>
      <ListItemText primary={label} primaryTypographyProps={{ fontWeight: 'inherit', variant: 'body2' }} />
    </ListItemButton>
  );
}

/**
 * @returns {JSX.Element} The sticky sidebar navigation.
 */
export default function SideNav() {
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        width: LAYOUT.sidebarWidth, flexShrink: 0, position: 'sticky',
        top: LAYOUT.topBarHeight, alignSelf: 'flex-start', p: 2,
        height: `calc(100vh - ${LAYOUT.topBarHeight}px)`, borderRight: `1px solid ${T.line}`,
        bgcolor: T.surface,
      }}
    >
      <Typography variant="overline" sx={{ color: T.ink3, px: 1 }}>Workflow</Typography>
      <List component="div" dense disablePadding>
        {WORKFLOW_ITEMS.map((i) => <Item key={i.to} {...i} />)}
      </List>
      <Typography variant="overline" sx={{ color: T.ink3, px: 1, display: 'block', mt: 2 }}>
        Reference
      </Typography>
      <List component="div" dense disablePadding>
        <Item {...REFERENCE_ITEM} />
      </List>
    </Box>
  );
}
