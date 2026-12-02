/**
 * Health indicator for the top bar: a dot or icon plus a text label, never colour alone.
 * Announces changes politely and offers Retry when the service is unreachable (FR010, NFR005).
 */
import { CloudOff, LoaderCircle, TriangleAlert } from '@/components/icons.js';

import { Button } from './ui/button.jsx';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip.jsx';

const LABELS = {
  checking: 'Checking service…',
  ready: 'Service ready',
  model_unavailable: 'Model unavailable',
  unreachable: 'Service unreachable',
};

/** The icon for the state; aria-hidden because the text carries the meaning. */
function StateIcon({ state }) {
  if (state === 'checking') return <LoaderCircle aria-hidden className="size-3.5 animate-spin text-muted-foreground" />;
  if (state === 'ready') return <span aria-hidden className="size-2 rounded-full bg-health-ok" />;
  if (state === 'model_unavailable') return <TriangleAlert aria-hidden className="size-4 text-review" />;
  return <CloudOff aria-hidden className="size-4 text-destructive" />;
}

/**
 * The indicator for `state` ('checking', 'ready', 'model_unavailable', 'unreachable'); `onRetry`
 * runs on Retry. The text is visible from 600 px and kept for screen readers below.
 */
export default function HealthIndicator({ state, onRetry }) {
  const hint = state === 'model_unavailable' ? 'Scoring is off. The charts still work.' : '';
  const status = (
    <span role="status" aria-label={`Service status: ${LABELS[state]}`} className="flex items-center gap-1.5">
      <StateIcon state={state} />
      {/* One text node only: visible when there is room, visually hidden otherwise. */}
      <span className="text-ui text-ink-2 max-sm:sr-only">{LABELS[state]}</span>
    </span>
  );
  return (
    <div className="flex items-center gap-1">
      {hint ? (
        <Tooltip>
          <TooltipTrigger asChild>{status}</TooltipTrigger>
          <TooltipContent>{hint}</TooltipContent>
        </Tooltip>
      ) : status}
      {state === 'unreachable' && (
        <Button variant="link" size="sm" onClick={onRetry} aria-label="Retry service check" className="ml-1">
          Retry
        </Button>
      )}
    </div>
  );
}
