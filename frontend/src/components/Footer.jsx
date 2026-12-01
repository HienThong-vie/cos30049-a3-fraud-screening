/**
 * Footer with the synthetic-data notice, the decision-support wording, the data credit and a
 * link to the States screen (NFR004, OOS03).
 */
import { Link } from 'react-router-dom';

import { REFERENCE_ITEM } from './navItems.js';

/**
 * @returns {JSX.Element} The footer.
 */
export default function Footer() {
  return (
    <footer className="mt-24 flex flex-col gap-2 border-t pt-6 pb-2 text-xs text-muted-foreground sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <p className="max-w-xl">
        Synthetic data only. Decision support, not a decision: a fraud analyst makes every call.
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <span>BAF data: Jesus et al. 2022, CC BY-NC-SA 4.0</span>
        <Link to={REFERENCE_ITEM.to} className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:decoration-foreground">
          {REFERENCE_ITEM.label}
        </Link>
      </p>
    </footer>
  );
}
