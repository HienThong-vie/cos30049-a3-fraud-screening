/**
 * Desktop sidebar (900 px and up): the numbered "Workflow" steps plus the "Reference" group.
 * Serves the navigation and keyboard requirements (NFR005).
 */
import { NavLink } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { REFERENCE_ITEM, WORKFLOW_ITEMS } from './navItems.js';

/**
 * @param {{to: string, label: string, Icon: import('react').ElementType, end?: boolean, step?: string}} props One entry.
 * @returns {JSX.Element} A link; NavLink sets aria-current="page" on the active route.
 */
function Item({ to, label, Icon, end, step }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cn(
        'flex h-9 items-center gap-2.5 rounded-r-md border-l-2 border-transparent px-2.5 text-ui text-ink-2 no-underline hover:bg-secondary hover:text-foreground',
        isActive && 'border-l-primary bg-accent font-semibold text-accent-foreground hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1 truncate">{label}</span>
      {step && <span aria-hidden className="font-mono text-2xs text-muted-foreground">{step}</span>}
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
      className="sticky top-(--topbar-h) flex h-[calc(100vh-var(--topbar-h))] flex-col gap-6 px-3 py-5"
    >
      <div className="flex flex-col gap-0.5">
        <GroupLabel>Workflow</GroupLabel>
        {WORKFLOW_ITEMS.map((i) => <Item key={i.to} {...i} />)}
      </div>
      <div className="flex flex-col gap-0.5">
        <GroupLabel>Reference</GroupLabel>
        <Item {...REFERENCE_ITEM} />
      </div>
      <p className="mt-auto px-2.5 text-xs leading-relaxed text-muted-foreground">
        Decision support only. A fraud analyst reviews every case and makes the decision.
      </p>
    </nav>
    </div>
  );
}
