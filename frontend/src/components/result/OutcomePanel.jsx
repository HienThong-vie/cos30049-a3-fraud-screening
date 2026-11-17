/**
 * Outcome panel of S03 (FR004, FR005): the API label with icon and text, model score,
 * review threshold, score scale and metadata. The label is shown exactly as returned; it is
 * never recomputed from the rounded numbers (decision support only, OOS03).
 */
import { cn } from '@/lib/utils';
import LabelBadge from '../LabelBadge.jsx';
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
 * Horizontal scale from 0 to 1: a navy fill to the model score and a dashed ink marker at the
 * review threshold, with tick labels under it.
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
      <div className="relative h-3 rounded-sm border border-line-strong bg-muted">
        <div className="absolute inset-y-0 left-0 rounded-l-sm bg-primary" style={{ width: pct(score) }} />
        {/* A card-coloured halo keeps the ink marker visible where it crosses the navy fill. */}
        <div className="absolute -inset-y-2 w-[2px] -translate-x-1/2 bg-foreground ring-2 ring-card" style={{ left: pct(threshold) }} />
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
 * @param {{label: string, value: string, testId: string, note?: string}} props Content.
 * @returns {JSX.Element} A term and its value.
 */
function Figure({ label, value, testId, note }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-ui text-muted-foreground">{label}</dt>
      <dd className="font-mono text-4xl leading-none font-medium tracking-tight tabular-nums" data-testid={testId}>{value}</dd>
      {note && <dd className="text-ui text-ink-2">{note}</dd>}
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
  const budgetPct = Math.round(result.fpr_budget * 100);
  return (
    <Card
      role="region"
      aria-label="Outcome"
      aria-busy={updating}
      className={cn('transition-opacity', review && 'border-t-2 border-t-review', updating && 'opacity-60')}
    >
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <LabelBadge label={result.label} size="lg" />
          <p className="text-xs text-muted-foreground">
            Scored {timeOf(result.scored_at)} · <span className="font-mono">{result.model_version}</span> · ID{' '}
            <span className="font-mono">{String(result.id).slice(0, 8)}</span>
          </p>
        </div>
        <dl className="flex flex-wrap gap-x-12 gap-y-4">
          <Figure label="Model score" value={fmt3(result.score)} testId="score" />
          <Figure label="Review threshold" value={fmt3(result.threshold)} testId="threshold" note={`${budgetPct}% FPR budget`} />
        </dl>
        <ScoreScale score={result.score} threshold={result.threshold} />
        <p className="max-w-prose text-body">
          {review
            ? 'The model score is at or above the review threshold. Check this application by hand before you decide.'
            : 'The model score is below the review threshold. That does not confirm the application is genuine: the model misses some fraud.'}
        </p>
      </CardContent>
    </Card>
  );
}
