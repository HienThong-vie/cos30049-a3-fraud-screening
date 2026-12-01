/**
 * Submit bar of the form (FR003, FR010, T16): progress, the review-budget choice, the submit
 * button with its busy status, and Clear form. It sticks to the bottom of the window, so
 * "Get model score" is always in reach while the analyst works through the sections. Submit is
 * disabled while the request runs. On phones it sits at the end of the form instead, because a
 * sticky bar with the budget choice would cover a third of a small screen.
 */
import { Button } from '../ui/button.jsx';
import { FieldLegend, FieldSet } from '../ui/field.jsx';
import { Spinner } from '../ui/spinner.jsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.jsx';

/**
 * @param {object} props
 * @param {number} props.budget Current FPR budget (0.05 or 0.01).
 * @param {(b: number) => void} props.onBudget Budget change handler.
 * @param {boolean} props.submitting True while the request runs.
 * @param {boolean} props.slow True once the request has run longer than 3 s.
 * @param {() => void} props.onClear Clear the form.
 * @param {number} props.filled Fields answered.
 * @param {number} props.total Total fields.
 * @returns {JSX.Element} The bar.
 */
export default function SubmitBar({ budget, onBudget, submitting, slow, onClear, filled, total }) {
  let status = `${filled} of ${total} filled. The result supports your review; you make the decision.`;
  if (submitting) status = slow ? 'Still working. The service is slower than usual…' : 'Scoring… usually under 3 seconds.';
  return (
    <div className="z-20 mt-6 flex flex-col gap-4 rounded-2xl border border-line-strong bg-card/95 p-4 backdrop-blur-md sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 md:sticky md:bottom-4 md:shadow-[0_10px_30px_-12px_rgba(26,25,23,0.18)]">
      <FieldSet className="gap-1.5">
        <FieldLegend variant="label" className="mb-0 text-xs text-ink-2">Review budget</FieldLegend>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={String(budget)}
          // Ignore "" so one budget is always chosen.
          onValueChange={(v) => { if (v) onBudget(Number(v)); }}
          disabled={submitting}
          aria-label="Review budget"
          className="flex-wrap"
        >
          <ToggleGroupItem value="0.05">5% FPR budget (default)</ToggleGroupItem>
          <ToggleGroupItem value="0.01">1% FPR budget</ToggleGroupItem>
        </ToggleGroup>
      </FieldSet>
      <p role="status" className="min-w-0 flex-[1_1_200px] text-ui text-muted-foreground sm:order-none">{status}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={onClear} disabled={submitting}>Clear form</Button>
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting && <Spinner data-icon="inline-start" />}
          {submitting ? 'Scoring…' : 'Get model score'}
        </Button>
      </div>
    </div>
  );
}
