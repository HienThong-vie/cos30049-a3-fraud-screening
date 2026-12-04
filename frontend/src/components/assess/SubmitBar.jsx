/**
 * Bottom bar of the Assess form: the review-budget choice, the submit button with its busy
 * status, and Clear form (FR003, FR010). Submit is disabled while the request runs.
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
 * @returns {JSX.Element} The bar.
 */
export default function SubmitBar({ budget, onBudget, submitting, slow, onClear }) {
  let status = 'The result supports your review. You make the final decision.';
  if (submitting) status = slow ? 'Still working. The service is slower than usual…' : 'Scoring… usually under 3 seconds.';
  return (
    <div className="mt-4 flex flex-col gap-4 rounded-lg border bg-card p-4">
      <details className="text-ui">
        <summary className="cursor-pointer font-semibold">Advanced options</summary>
        <FieldSet className="mt-3 gap-1.5">
          <FieldLegend variant="label" className="mb-0.5 text-ui">Review budget</FieldLegend>
          <p className="text-muted-foreground">The 1% setting uses a stricter cutoff and flags fewer cases.</p>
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
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting && <Spinner data-icon="inline-start" />}
          {submitting ? 'Scoring…' : 'Get model score'}
        </Button>
        <Button type="button" variant="ghost" onClick={onClear} disabled={submitting}>Clear form</Button>
        <p role="status" className="min-w-0 flex-[1_1_240px] text-ui text-muted-foreground">{status}</p>
      </div>
    </div>
  );
}
