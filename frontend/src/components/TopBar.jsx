/**
 * Sticky top bar: product name, synthetic-data tag, health indicator and the History and Ask
 * buttons that open the side panels (NFR004 notice, FR010 health, D1 history).
 */
import { History, MessageSquareText } from 'lucide-react';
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
    <header className="sticky top-0 z-40 flex h-(--topbar-h) items-center gap-2 border-b bg-card px-4 sm:gap-3 md:px-6">
      <Link to="/" className="flex min-w-0 items-baseline gap-2 text-foreground no-underline">
        <span className="font-mono text-ui font-semibold text-primary">BAF/4</span>
        <span className="truncate text-sm font-semibold max-sm:hidden">Account opening screening</span>
        <span className="truncate text-sm font-semibold sm:hidden">Screening</span>
      </Link>
      <Badge variant="review" className="max-md:hidden">Synthetic data only</Badge>
      <div className="flex-1" />
      <HealthIndicator state={health.state} onRetry={health.retry} />
      {/* One button per panel; below 900 px the text is visually hidden but stays the accessible name. */}
      <Button variant="outline" size="sm" onClick={() => onOpenPanel('history')} aria-label={`History${countText}`}>
        <History data-icon="inline-start" aria-hidden />
        <span className="max-md:sr-only">History{countText}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={() => onOpenPanel('chat')} aria-label="Ask about the tool">
        <MessageSquareText data-icon="inline-start" aria-hidden />
        <span className="max-md:sr-only">Ask</span>
      </Button>
    </header>
  );
}
