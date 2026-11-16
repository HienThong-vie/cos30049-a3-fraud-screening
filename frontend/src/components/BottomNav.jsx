/**
 * Bottom navigation for screens under 900 px: four workflow items, fixed to the bottom.
 * Serves NFR005 and NFR006 (360 and 768 px layouts).
 */
import { Box } from '@mui/material';
import { NavLink, useLocation } from 'react-router-dom';

import { LAYOUT, T } from '../theme/tokens.js';
import { WORKFLOW_ITEMS } from './navItems.js';

/**
 * Plain links (not BottomNavigation buttons) so Tab and Enter work as for any link and the
 * active page is exposed with aria-current.
 *
 * @returns {JSX.Element} The fixed bottom navigation.
 */
export default function BottomNav() {
  const { pathname } = useLocation();
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{
        position: 'fixed', left: 0, right: 0, bottom: 0, height: LAYOUT.bottomNavHeight,
        display: 'flex', bgcolor: T.surface, borderTop: `1px solid ${T.line}`, zIndex: 1100,
      }}
    >
      {WORKFLOW_ITEMS.map(({ to, label, Icon, end }) => {
        const active = end ? pathname === to : pathname.startsWith(to);
        return (
          <Box
            key={to}
            component={NavLink}
            to={to}
            end={end}
            sx={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: 0.25, textDecoration: 'none', minWidth: 0,
              color: active ? T.primary : T.ink3, fontSize: 12, fontWeight: active ? 600 : 400,
              '&:focus-visible': { outline: `2px solid ${T.primary}`, outlineOffset: -4 },
            }}
          >
            <Icon aria-hidden sx={{ fontSize: 22 }} />
            {label}
          </Box>
        );
      })}
    </Box>
  );
}
