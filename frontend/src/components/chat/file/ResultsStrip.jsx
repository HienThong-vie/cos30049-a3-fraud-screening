/**
 * Results strip of a scored file (T18, T19, FR004, FR005): counts per label, rows not scored,
 * records found, the review threshold and the FPR budget. Shared by the assistant's file card
 * and the Import tab. Text and icon carry every status, never colour alone (NFR005).
 */
import { TriangleAlert } from '../../icons.js';
import LabelBadge from '../../LabelBadge.jsx';

/** One labelled figure in the strip. */
function Stat({ label, value }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm tabular-nums">{value}</dd>
    </div>
  );
}

/** The strip for the `applications` block of an analyze or import response. */
export default function ResultsStrip({ apps }) {
  return (
    <dl className="flex flex-wrap items-end gap-x-6 gap-y-3 rounded-lg border bg-background px-3 py-2.5" aria-label="Results">
      <div className="flex flex-col gap-1">
        <dt><LabelBadge label="Needs review" /></dt>
        <dd className="font-mono text-sm tabular-nums">{apps.needs_review}</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt><LabelBadge label="Below review threshold" /></dt>
        <dd className="font-mono text-sm tabular-nums">{apps.below_threshold}</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="inline-flex items-center gap-1 text-xs font-medium text-ink-2">
          <TriangleAlert aria-hidden className="size-3.5" />Not scored
        </dt>
        <dd className="font-mono text-sm tabular-nums">{apps.invalid_count}</dd>
      </div>
      <Stat label="Records found" value={apps.found} />
      <Stat label="Review threshold" value={Number(apps.threshold).toFixed(3)} />
      <Stat label="FPR budget" value={`${Math.round(apps.fpr_budget * 100)}%`} />
    </dl>
  );
}
