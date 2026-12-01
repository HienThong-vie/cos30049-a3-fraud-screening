/**
 * "How a result reads" panel of the home hero (T17, FR005, OOS03). One 0 to 1 scale split at the
 * review threshold: below it "Below review threshold", from it up "Needs review". A budget switch
 * slides the threshold between the two budgets and counts its value across, so the visitor sees
 * what the budget does before scoring anything. Thresholds and the fraud cases found come from
 * GET /api/model; no score is shown, because only the model gives one.
 */
import { useState } from 'react';

import CountUp from '../CountUp.jsx';
import ErrorNotice from '../ErrorNotice.jsx';
import { CircleMinus, Flag } from '../icons.js';
import { Skeleton } from '../ui/skeleton.jsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.jsx';
import { fmtInt } from '../../utils/overviewStats.js';

/** Three decimals, as the result page shows thresholds. */
const fmt3 = (value) => Number(value).toFixed(3);

/** @param {number} x Position from 0 to 1. @returns {string} The same position as a CSS percentage. */
const pct = (x) => `${Math.min(1, Math.max(0, x)) * 100}%`;

/**
 * The split scale. On first paint the notch slides out from 0 while its figure counts up to the
 * same value; afterwards a budget change moves the zone, notch and figure together (CSS
 * transitions plus a count of the same length).
 *
 * @param {{threshold: number, label: string}} props Threshold and its budget label.
 * @returns {JSX.Element} The scale.
 */
function SplitScale({ threshold, label }) {
  return (
    <div
      role="img"
      aria-label={`Score scale from 0 to 1, split at the review threshold ${fmt3(threshold)} (${label}). Scores at or above it are marked Needs review.`}
      className="flex flex-col gap-2"
    >
      <div aria-hidden className="flex items-center justify-between gap-3 text-ui">
        <span className="animate-rise flex items-center gap-1.5 text-ink-2" style={{ '--i': 4 }}>
          <CircleMinus className="size-4 text-below" />
          Below review threshold
        </span>
        <span className="animate-rise flex items-center gap-1.5 font-medium text-review-fg" style={{ '--i': 5 }}>
          <Flag className="size-4 text-review" />
          Needs review
        </span>
      </div>
      <div className="relative h-9">
        {/* Track: grey below the threshold, ochre from it up. The grey track draws in from the left,
            and the ochre zone fades in once the notch has reached the threshold. */}
        <div className="animate-grow-x absolute inset-x-0 top-3.5 h-2 overflow-hidden rounded-full bg-line-strong">
          <div
            className="animate-fade absolute inset-y-0 right-0 bg-review transition-[left] duration-800 ease-glide"
            style={{ left: pct(threshold), '--motion-delay': '950ms' }}
          />
        </div>
        {/* Notch: an ink bar with a card-coloured ring so it stays visible on both zones. */}
        <div
          className="animate-from-start absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card transition-[left] duration-800 ease-glide"
          style={{ left: pct(threshold) }}
        />
      </div>
      <div aria-hidden className="relative h-4 font-mono text-2xs text-muted-foreground">
        <span className="absolute left-0">0.00</span>
        <span
          className="animate-from-start absolute -translate-x-1/2 font-medium whitespace-nowrap text-foreground transition-[left] duration-800 ease-glide"
          style={{ left: pct(threshold) }}
        >
          {/* Fades in as it leaves 0, so it never sits on top of the "0.00" tick. */}
          <span className="animate-fade inline-block" style={{ '--motion-delay': '420ms' }}>
            <CountUp value={threshold} format={fmt3} delay={240} />
          </span>
        </span>
        <span className="absolute right-0">1.00</span>
      </div>
    </div>
  );
}

/**
 * @param {object} props
 * @param {object|null} props.model GET /api/model body, or null while loading or failed.
 * @param {'loading'|'ready'|'error'} props.status Request state of the model card.
 * @param {unknown} [props.error] Normalised error when the request failed.
 * @param {() => void} props.onRetry Fetches the model card again.
 * @returns {JSX.Element} The panel.
 */
export default function ReviewLine({ model, status, error, onRetry }) {
  // Strictest budget last, so the default (5%) is first in the switch.
  const budgets = [...(model?.budgets ?? [])].sort((a, b) => b.fpr_budget - a.fpr_budget);
  const [chosen, setChosen] = useState(null);
  const current = budgets.find((b) => b.fpr_budget === (chosen ?? model?.headline_budget)) ?? budgets[0] ?? null;

  return (
    <aside aria-labelledby="review-line-title" className="animate-rise relative overflow-hidden rounded-2xl border bg-card" style={{ '--i': 2 }}>
      <div aria-hidden className="bg-dotgrid absolute inset-x-0 top-0 h-28 opacity-70" />
      <div className="relative flex flex-col gap-6 p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <p className="type-eyebrow text-muted-foreground">How a result reads</p>
            <h2 id="review-line-title" className="text-lg font-semibold tracking-[-0.01em]">One score, one line</h2>
          </div>
          {budgets.length > 1 && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={String(current.fpr_budget)}
              onValueChange={(v) => { if (v) setChosen(Number(v)); }}
              aria-label="Review budget for this illustration"
            >
              {budgets.map((b) => {
                const text = `${Math.round(b.fpr_budget * 100)}% FPR`;
                return <ToggleGroupItem key={b.fpr_budget} value={String(b.fpr_budget)} aria-label={text}>{text}</ToggleGroupItem>;
              })}
            </ToggleGroup>
          )}
        </div>

        {status === 'loading' && <Skeleton aria-label="Loading the review thresholds" className="h-[5.5rem] w-full" />}
        {status === 'error' && <ErrorNotice error={error} what="load the review thresholds" onRetry={onRetry} />}
        {current && (
          <>
            <SplitScale threshold={current.threshold} label={current.label} />
            <div className="flex flex-col gap-3">
              <p className="leading-7 text-ink-2">
                Every application gets a model score from 0 to 1. At the {current.label}, a score of{' '}
                <span className="font-mono text-foreground">{fmt3(current.threshold)}</span> or more is marked{' '}
                <span className="font-medium text-foreground">Needs review</span> for a fraud analyst to check.
                Below it does not mean safe.
              </p>
              {/* role="status": the sentence changes with the switch, so screen readers hear the new figures. */}
              <p role="status" className="border-t pt-3 text-ui text-muted-foreground">
                In test months 6–7 this budget found{' '}
                <span className="font-mono text-foreground">{fmtInt(current.tp)}</span> of{' '}
                <span className="font-mono text-foreground">{fmtInt(current.fraud_cases)}</span> fraud cases (exploratory).
              </p>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
