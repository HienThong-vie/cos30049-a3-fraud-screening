/**
 * Sticky top bar: product name, synthetic-data tag, health indicator and the History and Ask
 * buttons that open the side panels (NFR004 notice, FR010 health, D1 history).
 */
import { History, MessageSquareText, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import HealthIndicator from './HealthIndicator.jsx';
import { Badge } from './ui/badge.jsx';
import { Button } from './ui/button.jsx';

/**
 * @param {object} props
 * @param {{state: string, retry: () => void}} props.health Result of useHealth().
 * @param {(panel: 'history'|'chat') => void} props.onOpenPanel Opens a side panel.
 * @param {number|null} [props.historyCount] Predictions in this session, or null when unknown.
 * @returns {JSX.Element} The top bar.
 */
export default function TopBar({ health, onOpenPanel, historyCount = null }) {
  const countText = historyCount === null ? '' : ` (${historyCount})`;
  return (
    <header className="sticky top-0 z-40 flex h-(--topbar-h) items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-5">
      <Link to="/" className="flex min-w-0 items-center gap-2.5 text-foreground no-underline">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-hero text-hero-accent">
          <ShieldCheck aria-hidden className="size-5" />
        </span>
        <span className="truncate text-sm font-semibold tracking-tight sm:text-base">Fraud Screening</span>
      </Link>
      <Badge variant="outline" className="max-md:hidden">Synthetic data only</Badge>
      <div className="flex-1" />
      <HealthIndicator state={health.state} onRetry={health.retry} />
      <Button variant="outline" size="sm" onClick={() => onOpenPanel('history')} aria-label={`History${countText}`}>
        <History data-icon="inline-start" aria-hidden />
        <span className="max-sm:sr-only">History{countText}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={() => onOpenPanel('chat')} aria-label="Ask about the tool">
        <MessageSquareText data-icon="inline-start" aria-hidden />
        <span className="max-sm:sr-only">Ask</span>
      </Button>
    </header>
  );
}
