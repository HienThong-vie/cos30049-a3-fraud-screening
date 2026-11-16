/**
 * App shell: skip link, top bar, navigation (sidebar or bottom nav), main landmark, footer
 * and the History and Chat panel slots. Serves NFR005, NFR006 and the S01-S05 layout.
 */
import { Box, Typography, useMediaQuery } from '@mui/material';
import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router-dom';

import useHealth from '../hooks/useHealth.js';
import { LAYOUT, T } from '../theme/tokens.js';
import BottomNav from './BottomNav.jsx';
import Footer from './Footer.jsx';
import SideNav from './SideNav.jsx';
import SkipLink from './SkipLink.jsx';
import SlotDrawer from './SlotDrawer.jsx';
import TopBar from './TopBar.jsx';

/**
 * Lay out the shell around the routed page (`<Outlet />`).
 *
 * @returns {JSX.Element} The shell.
 */
export default function AppShell() {
  const health = useHealth();
  const wide = useMediaQuery((t) => t.breakpoints.up('md'));
  const small = useMediaQuery((t) => t.breakpoints.down('sm'));
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const panel = params.get('panel');
  const first = useRef(true);

  // Move focus to the page h1 after a route change so keyboard and screen-reader users
  // land on the new content. Skipped on first load so the skip link stays the first tab stop.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector('main h1')?.focus();
  }, [pathname]);

  /** Open a panel by setting ?panel=, which keeps the current screen mounted. */
  const openPanel = (name) => setParams((p) => { p.set('panel', name); return p; });
  /** Close any panel by removing ?panel=. */
  const closePanel = () => setParams((p) => { p.delete('panel'); return p; });

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: T.canvas }}>
      <SkipLink />
      <TopBar health={health} onOpenPanel={openPanel} />
      {small && (
        <Box sx={{ bgcolor: T.subtle, borderBottom: `1px solid ${T.line}`, px: 2, py: 0.5 }}>
          <Typography variant="caption" sx={{ color: T.ink2 }}>
            Synthetic data only · decision support, not a decision
          </Typography>
        </Box>
      )}
      <Box sx={{ display: 'flex' }}>
        {wide && <SideNav />}
        <Box
          component="main"
          id="main"
          sx={{
            flex: 1, minWidth: 0, mx: 'auto', maxWidth: LAYOUT.contentMaxWidth,
            px: { xs: 2, sm: 3, md: 4 }, pt: 3,
            pb: wide ? 4 : `${LAYOUT.bottomNavHeight + 44}px`, // clears the bottom nav
          }}
        >
          <Outlet />
          <Footer />
        </Box>
      </Box>
      {!wide && <BottomNav />}
      <SlotDrawer open={panel === 'history'} title="Session history" onClose={closePanel}>
        <Typography variant="body2" sx={{ color: T.ink3 }}>
          History list arrives with task T06. It holds score, label and factors only, never form values.
        </Typography>
      </SlotDrawer>
      <SlotDrawer open={panel === 'chat'} title="Ask about the tool" onClose={closePanel}>
        <Typography variant="body2" sx={{ color: T.ink3 }}>
          Optional chat panel arrives with task K09.
        </Typography>
      </SlotDrawer>
    </Box>
  );
}
