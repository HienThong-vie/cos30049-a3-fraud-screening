/**
 * Sticky top bar (T16): the product mark and name, the main navigation on wide screens, the
 * service-health indicator and the History button (NFR004 notice, FR010 health, D1 history).
 * On phones the navigation moves to the bottom nav, so only one "Main" landmark exists.
 */
import { Link, useLocation } from 'react-router-dom';

import { cn } from '@/lib/utils';
import BrandMark from './BrandMark.jsx';
import HealthIndicator from './HealthIndicator.jsx';
import { History } from './icons.js';
import { NAV_ITEMS, isCurrent } from './navItems.js';
import { Button } from './ui/button.jsx';

/**
 * Text links for the four destinations; the current one is ink with an underline bar.
 *
 * @returns {JSX.Element} The main navigation.
 */
function TopNav() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main" className="flex h-full items-stretch gap-1">
      {NAV_ITEMS.map((item) => {
        const current = isCurrent(item, pathname);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'relative flex items-center rounded-md px-3 text-[0.875rem] no-underline transition-colors focus-visible:-outline-offset-2',
              current ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
            {/* The bar marks the current page alongside the bolder weight, never colour alone. It grows
                out from the centre on the new page and shrinks on the old one (T17). */}
            <span
              aria-hidden
              className={cn(
                'absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-foreground transition duration-300 ease-glide',
                current ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
              )}
            />
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * @param {object} props
 * @param {{state: string, retry: () => void}} props.health Result of useHealth().
 * @param {(panel: 'history'|'chat') => void} props.onOpenPanel Opens a side panel.
 * @param {number|null} [props.historyCount] Predictions in this session, or null when unknown.
 * @param {boolean} props.wide True on screens 900 px and wider, where the navigation lives here.
 * @returns {JSX.Element} The top bar.
 */
export default function TopBar({ health, onOpenPanel, historyCount = null, wide }) {
  const countText = historyCount === null ? '' : ` (${historyCount})`;
  return (
    <header className="sticky top-0 z-40 h-(--topbar-h) border-b bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1200px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="mr-3 flex min-w-0 items-center gap-2.5 text-foreground no-underline">
          <BrandMark className="size-7 shrink-0" />
          <span className="truncate text-[0.9375rem] font-semibold tracking-[-0.01em]">Fraud Screening</span>
          <span className="type-eyebrow mt-0.5 rounded-sm border border-line-strong px-1.5 text-muted-foreground max-lg:hidden">
            Synthetic data
          </span>
        </Link>
        {wide && <TopNav />}
        <div className="flex-1" />
        <HealthIndicator state={health.state} onRetry={health.retry} />
        {/* Below 900 px the text is visually hidden but stays the accessible name. */}
        <Button variant="ghost" size="sm" onClick={() => onOpenPanel('history')} aria-label={`History${countText}`}>
          <History data-icon="inline-start" aria-hidden />
          <span className="max-md:sr-only">History{countText}</span>
        </Button>
      </div>
    </header>
  );
}
