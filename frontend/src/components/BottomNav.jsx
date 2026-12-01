/**
 * Bottom navigation for screens under 900 px (T16): the four destinations with an icon and a
 * short label, fixed to the bottom. Serves NFR005 and NFR006 (360 and 768 px layouts).
 */
import { Link, useLocation } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { NAV_ITEMS, isCurrent } from './navItems.js';

/**
 * Plain links so Tab and Enter work as for any link and the current page is exposed with
 * aria-current. The current item is ink with a filled icon and a top bar, not colour alone.
 *
 * @returns {JSX.Element} The bottom navigation.
 */
export default function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex h-(--bottomnav-h) border-t bg-background/95 backdrop-blur-md">
      {NAV_ITEMS.map((item) => {
        const current = isCurrent(item, pathname);
        const { Icon } = item;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs no-underline focus-visible:-outline-offset-4',
              current ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}
          >
            <span aria-hidden className={cn('absolute inset-x-5 top-0 h-0.5 rounded-full bg-foreground', current ? 'opacity-100' : 'opacity-0')} />
            <Icon aria-hidden className="size-5" weight={current ? 'fill' : 'regular'} />
            {item.short}
          </Link>
        );
      })}
    </nav>
  );
}
