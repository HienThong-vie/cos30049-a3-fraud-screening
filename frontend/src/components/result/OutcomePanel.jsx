/**
 * Verdict panel of the result page (FR004, FR005, T16). It leads with the API label as a plain
 * sentence, then the model score against the review threshold as two large figures and one
 * scale, then what the label means. The label is shown exactly as returned; it is never
 * recomputed from the rounded numbers (decision support only, OOS03).
 *
 * Motion (T17): the score fill and dot slide out from 0 while the score counts up to the same
 * value. The threshold is a setting, so it appears as is; a budget switch then moves the notch
 * and the dot, and counts both figures, from the old values to the new ones. The verdict lines
 * are keyed by label, so they rise again only when the label changes.
 */
import { cn } from '@/lib/utils';
import CountUp from '../CountUp.jsx';
import LabelBadge from '../LabelBadge.jsx';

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

/** Shared slide for the fill, the dot and the notch: same length and curve as the counted figures. */
const SLIDE = 'duration-800 ease-glide';

/**
 * Horizontal scale from 0 to 1: a fill up to the model score ending in a dot, and an ink notch
 * labelled with the review threshold. Ochre when the label is "Needs review", grey otherwise.
 *
 * @param {{score: number, threshold: number, review: boolean}} props Values to draw.
 * @returns {JSX.Element} The scale.
 */
function ScoreScale({ score, threshold, review }) {
  const pct = (x) => `${Math.min(1, Math.max(0, x)) * 100}%`;
  return (
    <div
      role="img"
      aria-label={`Score scale from 0 to 1. Model score ${fmt3(score)}. Review threshold ${fmt3(threshold)}.`}
      className="flex flex-col gap-2 pt-7"
    >
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className={cn('animate-fill-in absolute inset-y-0 left-0 rounded-full transition-[width,background-color]', SLIDE, review ? 'bg-review' : 'bg-below')}
          style={{ width: pct(score) }}
        />
        {/* Threshold notch with its value above it. */}
        <div className={cn('animate-fade absolute -top-7 bottom-[-0.5rem] flex -translate-x-1/2 flex-col items-center transition-[left]', SLIDE)} style={{ left: pct(threshold) }}>
          <span className="font-mono text-2xs whitespace-nowrap text-ink-2">threshold {fmt3(threshold)}</span>
          <span className="mt-1 w-0.5 flex-1 rounded-full bg-foreground" />
        </div>
        {/* Score dot; a card-coloured ring keeps it visible where it meets the notch. */}
        <span
          className={cn(
            'animate-from-start absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-card transition-[left,background-color]',
            SLIDE,
            review ? 'bg-review' : 'bg-below',
          )}
          style={{ left: pct(score) }}
        />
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
 * One labelled figure (model score or threshold). It counts to its value with the scale's slide;
 * with fromZero false it appears as is and counts only when the value changes.
 *
 * @param {{label: string, value: number, testId: string, note?: string, accent?: boolean, fromZero?: boolean}} props Content.
 * @returns {JSX.Element} A term and its value.
 */
function Figure({ label, value, testId, note, accent = false, fromZero = true }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-ui text-muted-foreground">{label}</dt>
      <dd className={cn('type-display text-6xl tabular-nums transition-colors sm:text-7xl', accent && 'text-review')} data-testid={testId}>
        <CountUp value={value} format={fmt3} delay={240} fromZero={fromZero} />
      </dd>
      {note && <dd className="text-ui text-ink-2">{note}</dd>}
    </div>
  );
}

/**
 * @param {object} props
 * @param {object} props.result PredictResponse from the API.
 * @param {boolean} [props.updating] Dim the figures while a budget switch runs.
 * @param {import('react').ReactNode} [props.controls] Budget switch and its messages, shown at the foot.
 * @returns {JSX.Element} The panel.
 */
export default function OutcomePanel({ result, updating = false, controls = null }) {
  const review = result.label === 'Needs review';
  const budgetPct = Math.round(result.fpr_budget * 100);
  return (
    <section
      aria-label="Outcome"
      aria-busy={updating}
      className={cn(
        'flex flex-col gap-8 rounded-2xl border bg-card p-6 transition-opacity sm:p-9',
        review && 'border-review-border',
        updating && 'opacity-60',
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <LabelBadge key={result.label} label={result.label} size="lg" className="animate-rise" />
          <p className="text-xs text-muted-foreground">
            Scored {timeOf(result.scored_at)} · <span className="font-mono">{result.model_version}</span> · ID{' '}
            <span className="font-mono">{String(result.id).slice(0, 8)}</span>
          </p>
        </div>
        <p key={`verdict-${result.label}`} className="type-display animate-rise max-w-3xl text-4xl sm:text-5xl" style={{ '--i': 1 }}>
          {review
            ? 'This application needs a second look.'
            : 'This application is below the review threshold.'}
        </p>
        <p key={`meaning-${result.label}`} className="animate-rise max-w-2xl text-base leading-7 text-ink-2" style={{ '--i': 2 }}>
          {review
            ? 'Its model score is at or above the review threshold. Check it by hand before you decide.'
            : 'Its model score is under the review threshold. That does not confirm it is genuine: the model misses some fraud.'}
        </p>
      </div>
      <div className="grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-14">
        <dl className="flex flex-wrap gap-x-12 gap-y-4">
          <Figure label="Model score" value={result.score} testId="score" accent={review} />
          <Figure label="Review threshold" value={result.threshold} testId="threshold" note={`${budgetPct}% FPR budget`} fromZero={false} />
        </dl>
        <ScoreScale score={result.score} threshold={result.threshold} review={review} />
      </div>
      {controls && <div className="border-t pt-6">{controls}</div>}
    </section>
  );
}
