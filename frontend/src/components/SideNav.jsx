/**
 * Desktop sidebar (900 px and up): the screening workflow.
 * Serves the navigation and keyboard requirements (NFR005).
 */
import { NavLink } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { WORKFLOW_ITEMS } from './navItems.js';

/**
 * @param {{to: string, label: string, Icon: import('react').ElementType, end?: boolean}} props One entry.
 * @returns {JSX.Element} A link; NavLink sets aria-current="page" on the active route.
 */
function Item({ to, label, Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cn(
        'flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm text-ink-2 no-underline hover:bg-secondary hover:text-foreground',
        isActive && 'bg-accent font-semibold text-accent-foreground hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1 truncate">{label}</span>
    </NavLink>
  );
}

/**
 * @param {{children: import('react').ReactNode}} props Group label text.
 * @returns {JSX.Element} A small uppercase group label.
 */
function GroupLabel({ children }) {
  return <p className="px-2.5 pb-1 text-2xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">{children}</p>;
}

/**
 * @returns {JSX.Element} The sticky sidebar navigation.
 */
export default function SideNav() {
  return (
    // The outer column stretches to the page height so the panel colour runs to the footer;
    // the nav inside stays pinned under the top bar while the page scrolls.
    <div className="w-(--sidebar-w) shrink-0 border-r bg-card">
      <nav
        aria-label="Main"
        className="sticky top-(--topbar-h) flex min-h-[calc(100svh-var(--topbar-h))] flex-col gap-6 px-3 py-6"
      >
        <div className="flex flex-col gap-1">
          <GroupLabel>Screening</GroupLabel>
          {WORKFLOW_ITEMS.map((i) => <Item key={i.to} {...i} />)}
        </div>
        <p className="mt-auto rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed text-ink-2">
          A fraud analyst reviews every case and makes the decision.
        </p>
      </nav>
    </div>
  );
}
