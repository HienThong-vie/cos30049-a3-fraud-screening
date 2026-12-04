/**
 * Score, review threshold, scale and metadata for the screening result.
 */
import { cn } from '@/lib/utils';
import { Card, CardContent } from '../ui/card.jsx';

/**
 * @param {number} value A model score or threshold.
 * @returns {string} The value with 3 decimals.
 */
const fmt3 = (value) => Number(value).toFixed(3);

/**
 * @param {string} iso ISO timestamp from the API.
 * @returns {string} Local HH:mm, or the raw text when it cannot be parsed.
 */
function timeOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Tick positions on the 0 to 1 scale. */
const TICKS = [0, 0.25, 0.5, 0.75, 1];

/**
 * Horizontal scale from 0 to 1, with a fill to the model score and a marker at the review threshold.
 *
 * @param {{score: number, threshold: number}} props Values to draw.
 * @returns {JSX.Element} The scale.
 */
function ScoreScale({ score, threshold }) {
  const pct = (x) => `${Math.min(1, Math.max(0, x)) * 100}%`;
  return (
    <div
      role="img"
      aria-label={`Score scale from 0 to 1. Model score ${fmt3(score)}. Review threshold ${fmt3(threshold)}.`}
      className="flex flex-col gap-1"
    >
      <div className="relative h-3 rounded-full border border-line-strong bg-muted">
        <div className="absolute inset-y-0 left-0 rounded-l-sm bg-primary" style={{ width: pct(score) }} />
        {/* A card-coloured halo keeps the cutoff visible over the score fill. */}
        <div className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-review ring-2 ring-card" style={{ left: pct(threshold) }} />
      </div>
      <div aria-hidden className="relative h-4 font-mono text-2xs text-muted-foreground">
        {TICKS.map((t) => (
          <span
            key={t}
            className={cn('absolute', t === 0 ? '' : t === 1 ? '-translate-x-full' : '-translate-x-1/2')}
            style={{ left: pct(t) }}
          >
            {t.toFixed(2)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * One labelled figure (model score or threshold).
 *
 * @param {{label: string, value: string, testId: string}} props Content.
 * @returns {JSX.Element} A term and its value.
 */
function Figure({ label, value, testId }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg bg-muted p-3 sm:p-4">
      <dt className="text-ui font-medium text-ink-2">{label}</dt>
      <dd className="font-mono text-3xl leading-none font-medium tracking-tight tabular-nums sm:text-4xl" data-testid={testId}>{value}</dd>
    </div>
  );
}

/**
 * @param {object} props
 * @param {object} props.result PredictResponse from the API.
 * @param {boolean} [props.updating] Dim the figures while a budget switch runs.
 * @returns {JSX.Element} The panel.
 */
export default function OutcomePanel({ result, updating = false }) {
  const review = result.label === 'Needs review';
  return (
    <Card
      role="region"
      aria-label="Outcome"
      aria-busy={updating}
      className={cn('transition-opacity', review && 'border-t-2 border-t-review', updating && 'opacity-60')}
    >
      <CardContent className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3">
          <Figure label="Model score" value={fmt3(result.score)} testId="score" />
          <Figure label="Review cutoff" value={fmt3(result.threshold)} testId="threshold" />
        </dl>
        <ScoreScale score={result.score} threshold={result.threshold} />
        <p className="max-w-prose text-body" aria-live="polite">
          {review
            ? 'The score meets the cutoff. An analyst should take a closer look at this application.'
            : 'The score is below the cutoff. Use your usual checks when reviewing this application.'}
        </p>
        <p className="text-xs text-muted-foreground">
          Scored {timeOf(result.scored_at)} · <span className="font-mono">{result.model_version}</span> · ID{' '}
          <span className="font-mono">{String(result.id).slice(0, 8)}</span>
        </p>
      </CardContent>
    </Card>
  );
}
