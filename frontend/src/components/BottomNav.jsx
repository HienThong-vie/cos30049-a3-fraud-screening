/**
 * Bottom navigation for screens under 900 px: four workflow items, fixed to the bottom.
 * Serves NFR005 and NFR006 (360 and 768 px layouts).
 */
import { NavLink } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { WORKFLOW_ITEMS } from './navItems.js';

/**
 * Plain links so Tab and Enter work as for any link and the active page is exposed with
 * aria-current. The active item has a top rule and bold text as well as the navy colour.
 *
 * @returns {JSX.Element} The fixed bottom navigation.
 */
export default function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex h-(--bottomnav-h) border-t bg-card">
      {WORKFLOW_ITEMS.map(({ to, label, Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => cn(
            'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs text-muted-foreground no-underline focus-visible:-outline-offset-4',
            isActive && 'border-t-primary font-semibold text-primary',
          )}
        >
          <Icon aria-hidden className="size-5" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
